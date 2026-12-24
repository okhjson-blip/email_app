import { ImapFlow, type ListResponse } from 'imapflow'
import type {
  AccountConnectionInput,
  EmailAddress,
  Folder,
  FolderSpecialUse,
  SearchQuery
} from '@shared/types'
import type { AccountWithSecret } from '../db/repositories/accountRepo'
import type { DatabaseContext } from '../db'
import { parseMimeSource } from './mimeParser'
import { classifyMailError } from './smtpService'
import { parseReferencesHeader } from './threadBuilder'

function detectSpecialUse(box: ListResponse): FolderSpecialUse {
  const su = (box.specialUse || '').toLowerCase()
  const pathLower = box.path.toLowerCase()
  const nameLower = (box.name || '').toLowerCase()

  if (su === '\\inbox' || pathLower === 'inbox') return 'inbox'
  if (su === '\\sent' || /sent|보낸편지함|보낸메일함/.test(nameLower) || /sent/.test(pathLower)) {
    return 'sent'
  }
  if (su === '\\drafts' || /draft|임시보관함/.test(nameLower)) return 'drafts'
  if (su === '\\trash' || /trash|deleted|휴지통|지운편지함/.test(nameLower)) return 'trash'
  if (su === '\\junk' || /junk|spam|스팸/.test(nameLower)) return 'junk'
  if (su === '\\archive' || /archive|all mail|보관함/.test(nameLower)) return 'archive'
  return 'custom'
}

function localizedFolderName(box: ListResponse, specialUse: FolderSpecialUse): string {
  switch (specialUse) {
    case 'inbox':
      return '받은편지함'
    case 'sent':
      return '보낸편지함'
    case 'drafts':
      return '임시보관함'
    case 'trash':
      return '휴지통'
    case 'junk':
      return '스팸'
    case 'archive':
      return '보관함'
    default:
      return box.name || box.path
  }
}

function hasAttachmentInStructure(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false
  const n = node as {
    disposition?: string
    childNodes?: unknown[]
    dispositionParameters?: { filename?: string }
    parameters?: { name?: string }
  }
  if (n.disposition?.toLowerCase() === 'attachment') return true
  if (n.dispositionParameters?.filename || n.parameters?.name) {
    if (n.disposition?.toLowerCase() !== 'inline') return true
  }
  if (Array.isArray(n.childNodes)) {
    return n.childNodes.some((child) => hasAttachmentInStructure(child))
  }
  return false
}

function mapImapAddresses(
  list: Array<{ name?: string; address?: string }> | undefined
): EmailAddress[] {
  if (!list) return []
  return list
    .filter((a): a is { name?: string; address: string } => Boolean(a.address))
    .map((a) => ({ name: a.name || a.address, address: a.address }))
}

export async function testImapConnection(
  input: AccountConnectionInput
): Promise<{ ok: boolean; error?: string }> {
  const client = new ImapFlow({
    host: input.imapHost,
    port: input.imapPort,
    secure: input.imapSecure,
    auth: {
      user: input.email,
      pass: input.password
    },
    logger: false,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 12000
  })

  try {
    await client.connect()
    await client.list()
    await client.logout()
    return { ok: true }
  } catch (err) {
    try {
      client.close()
    } catch {
      // ignore
    }
    return { ok: false, error: classifyMailError(err) }
  }
}

export class ImapAccountWorker {
  private client: ImapFlow | null = null
  private idleClient: ImapFlow | null = null
  private disposed = false
  private reconnectTimer: NodeJS.Timeout | null = null
  private backoffMs = 3000

  constructor(
    private readonly account: AccountWithSecret,
    private readonly db: DatabaseContext,
    private readonly attachmentsDir: string,
    private readonly callbacks: {
      onNewArrival: (folderId: string, count: number, latestSubject: string, latestFrom: string) => void
      onStatusChange: (status: 'idle' | 'syncing' | 'error' | 'offline', message?: string) => void
    }
  ) {}

  private createClient(): ImapFlow {
    return new ImapFlow({
      host: this.account.imapHost,
      port: this.account.imapPort,
      secure: this.account.imapSecure,
      auth: {
        user: this.account.email,
        pass: this.account.password
      },
      logger: false,
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 60000
    })
  }

  private async ensureConnected(): Promise<ImapFlow> {
    if (this.client && this.client.usable) {
      return this.client
    }
    const next = this.createClient()
    next.on('error', (err) => {
      console.warn(`[IMAP:${this.account.email}] socket error:`, err.message)
    })
    await next.connect()
    this.client = next
    return next
  }

  async syncFolders(): Promise<Folder[]> {
    const client = await this.ensureConnected()
    const boxes = await client.list()
    const saved: Folder[] = []

    for (const box of boxes) {
      // Skip non-selectable container-only namespaces (like [Gmail])
      if (box.flags?.has('\\Noselect')) continue
      const specialUse = detectSpecialUse(box)
      const parentPath =
        box.parentPath && box.parentPath !== box.path ? box.parentPath : null
      const folder = this.db.folders.upsert({
        accountId: this.account.id,
        remotePath: box.path,
        name: localizedFolderName(box, specialUse),
        specialUse,
        delimiter: box.delimiter || '/',
        parentPath
      })
      saved.push(folder)
    }

    return saved
  }

  async syncFolder(folder: Folder, initialLimit = 80): Promise<{ newCount: number; latestSubject: string; latestFrom: string }> {
    const client = await this.ensureConnected()
    const lock = await client.getMailboxLock(folder.remotePath)
    let newCount = 0
    let latestSubject = ''
    let latestFrom = ''
    const newlyInserted: Array<{ id: string; uid: number }> = []

    try {
      const mailbox = client.mailbox
      if (!mailbox || mailbox.exists === 0) {
        this.db.folders.recalculateCounts(folder.id)
        return { newCount: 0, latestSubject: '', latestFrom: '' }
      }

      const uidValidity = Number(mailbox.uidValidity || 0)
      let lastSyncedUid = folder.lastSyncedUid
      if (folder.uidValidity !== 0 && folder.uidValidity !== uidValidity) {
        lastSyncedUid = 0
      }

      let range: string
      let byUid = false

      if (lastSyncedUid > 0) {
        range = `${lastSyncedUid + 1}:*`
        byUid = true
      } else {
        const startSeq = Math.max(1, mailbox.exists - initialLimit + 1)
        range = `${startSeq}:${mailbox.exists}`
        byUid = false
      }

      let maxUid = lastSyncedUid
      const fetchedBatch: Array<{
        uid: number
        subject: string
        fromName: string
        fromAddress: string
        to: EmailAddress[]
        cc: EmailAddress[]
        messageIdHeader: string | null
        inReplyTo: string | null
        references: string[]
        dateTs: number
        isRead: boolean
        isFlagged: boolean
        isDraft: boolean
        hasAttachments: boolean
        sizeBytes: number
      }> = []

      for await (const msg of client.fetch(
        range,
        {
          uid: true,
          envelope: true,
          flags: true,
          bodyStructure: true,
          size: true,
          internalDate: true,
          headers: ['references']
        },
        { uid: byUid }
      )) {
        if (byUid && msg.uid <= lastSyncedUid) continue
        const env = msg.envelope
        const from = mapImapAddresses(env?.from)[0] ?? { name: '', address: '' }
        const refHeader = msg.headers ? msg.headers.toString('utf8') : ''
        const refVal = refHeader.replace(/^references:\s*/i, '').trim()

        if (msg.uid > maxUid) maxUid = msg.uid

        fetchedBatch.push({
          uid: msg.uid,
          subject: env?.subject?.trim() || '(제목 없음)',
          fromName: from.name,
          fromAddress: from.address,
          to: mapImapAddresses(env?.to),
          cc: mapImapAddresses(env?.cc),
          messageIdHeader: env?.messageId ?? null,
          inReplyTo: env?.inReplyTo ?? null,
          references: parseReferencesHeader(refVal),
          dateTs: env?.date
            ? new Date(env.date).getTime()
            : msg.internalDate
              ? new Date(msg.internalDate).getTime()
              : Date.now(),
          isRead: Boolean(msg.flags?.has('\\Seen')),
          isFlagged: Boolean(msg.flags?.has('\\Flagged')),
          isDraft: Boolean(msg.flags?.has('\\Draft')),
          hasAttachments: hasAttachmentInStructure(msg.bodyStructure),
          sizeBytes: Number(msg.size || 0)
        })
      }

      if (fetchedBatch.length > 0) {
        this.db.adapter.transaction(() => {
          for (const item of fetchedBatch) {
            const id = this.db.messages.upsertMessage({
              accountId: this.account.id,
              folderId: folder.id,
              ...item
            })
            newlyInserted.push({ id, uid: item.uid })
            newCount++
            latestSubject = item.subject
            latestFrom = item.fromName || item.fromAddress
          }
          this.db.folders.updateSyncMeta(folder.id, uidValidity, maxUid)
          this.db.folders.recalculateCounts(folder.id)
        })
      } else {
        this.db.folders.updateSyncMeta(folder.id, uidValidity, maxUid)
        this.db.folders.recalculateCounts(folder.id)
      }
    } finally {
      lock.release()
    }

    // Eagerly prefetch full bodies of newest 12 messages in inbox so reading & snippets feel instant
    const prefetchTargets =
      folder.specialUse === 'inbox' ? newlyInserted.slice(-12).reverse() : newlyInserted.slice(-5).reverse()

    for (const target of prefetchTargets) {
      if (this.disposed) break
      try {
        await this.fetchFullMessage(folder, target.id, target.uid)
      } catch (err) {
        console.warn(`[IMAP:${this.account.email}] prefetch uid=${target.uid} failed:`, err)
      }
    }

    return { newCount, latestSubject, latestFrom }
  }

  async fetchFullMessage(folder: Folder, messageId: string, uid: number): Promise<void> {
    if (uid <= 0) return
    const client = await this.ensureConnected()
    const lock = await client.getMailboxLock(folder.remotePath)
    try {
      const download = await client.download(String(uid), undefined, { uid: true })
      const parsed = await parseMimeSource(download.content, {
        attachmentsDir: this.attachmentsDir,
        accountId: this.account.id,
        messageId,
        saveAttachmentsToDisk: true
      })

      this.db.messages.updateMessageBody(messageId, {
        textBody: parsed.textBody,
        htmlBody: parsed.htmlBody,
        snippet: parsed.snippet,
        attachments: parsed.attachments
      })
    } finally {
      lock.release()
    }
  }

  async updateFlags(folder: Folder, uids: number[], flag: '\\Seen' | '\\Flagged', add: boolean): Promise<void> {
    const validUids = uids.filter((u) => u > 0)
    if (validUids.length === 0) return
    const client = await this.ensureConnected()
    const lock = await client.getMailboxLock(folder.remotePath)
    try {
      const range = validUids.join(',')
      if (add) {
        await client.messageFlagsAdd(range, [flag], { uid: true })
      } else {
        await client.messageFlagsRemove(range, [flag], { uid: true })
      }
    } finally {
      lock.release()
    }
  }

  async moveMessages(sourceFolder: Folder, targetFolder: Folder, uids: number[]): Promise<void> {
    const validUids = uids.filter((u) => u > 0)
    if (validUids.length === 0) return
    const client = await this.ensureConnected()
    const lock = await client.getMailboxLock(sourceFolder.remotePath)
    try {
      await client.messageMove(validUids.join(','), targetFolder.remotePath, { uid: true })
    } finally {
      lock.release()
    }
  }

  async deleteMessages(folder: Folder, uids: number[]): Promise<void> {
    const validUids = uids.filter((u) => u > 0)
    if (validUids.length === 0) return
    const client = await this.ensureConnected()
    const lock = await client.getMailboxLock(folder.remotePath)
    try {
      await client.messageDelete(validUids.join(','), { uid: true })
    } finally {
      lock.release()
    }
  }

  async appendMessage(folder: Folder, rawMime: Buffer, flags: string[] = ['\\Seen']): Promise<void> {
    const client = await this.ensureConnected()
    await client.append(folder.remotePath, rawMime, flags)
  }

  async remoteSearch(folder: Folder, query: SearchQuery): Promise<number[]> {
    const client = await this.ensureConnected()
    const lock = await client.getMailboxLock(folder.remotePath)
    try {
      const criteria: Record<string, unknown> = {}
      if (query.from) criteria.from = query.from
      if (query.to) criteria.to = query.to
      if (query.subject) criteria.subject = query.subject
      if (query.text) criteria.text = query.text
      if (query.isUnread === true) criteria.seen = false
      if (query.isUnread === false) criteria.seen = true
      if (query.isFlagged) criteria.flagged = true
      if (query.afterTs) criteria.since = new Date(query.afterTs)
      if (query.beforeTs) criteria.before = new Date(query.beforeTs)

      if (Object.keys(criteria).length === 0) return []
      const res = await client.search(criteria, { uid: true })
      const uids = Array.isArray(res) ? res.slice(-40) : []
      return uids
    } finally {
      lock.release()
    }
  }

  async startIdle(): Promise<void> {
    if (this.disposed) return
    const inbox = this.db.folders.findBySpecialUse(this.account.id, 'inbox')
    if (!inbox) return

    const connectIdle = async (): Promise<void> => {
      if (this.disposed) return
      try {
        const idle = this.createClient()
        this.idleClient = idle

        idle.on('exists', async (data: { count: number; prevCount: number }) => {
          if (data.count > data.prevCount) {
            try {
              const latestInbox = this.db.folders.getById(inbox.id)
              if (!latestInbox) return
              const res = await this.syncFolder(latestInbox)
              if (res.newCount > 0) {
                this.callbacks.onNewArrival(
                  inbox.id,
                  res.newCount,
                  res.latestSubject,
                  res.latestFrom
                )
              }
            } catch (err) {
              console.warn(`[IMAP IDLE:${this.account.email}] sync on exists failed:`, err)
            }
          }
        })

        idle.on('close', () => {
          if (!this.disposed) {
            this.scheduleIdleReconnect()
          }
        })

        idle.on('error', (err) => {
          console.warn(`[IMAP IDLE:${this.account.email}] error:`, err.message)
        })

        await idle.connect()
        await idle.mailboxOpen(inbox.remotePath)
        this.backoffMs = 3000
      } catch (err) {
        this.callbacks.onStatusChange('offline', classifyMailError(err))
        this.scheduleIdleReconnect()
      }
    }

    await connectIdle()
  }

  private scheduleIdleReconnect(): void {
    if (this.disposed || this.reconnectTimer) return
    const delay = this.backoffMs
    this.backoffMs = Math.min(this.backoffMs * 2, 60000)
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      void this.startIdle()
    }, delay)
  }

  async dispose(): Promise<void> {
    this.disposed = true
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    try {
      await this.idleClient?.logout()
    } catch {
      this.idleClient?.close()
    }
    try {
      await this.client?.logout()
    } catch {
      this.client?.close()
    }
    this.idleClient = null
    this.client = null
  }
}
