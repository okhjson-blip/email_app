import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import type {
  AccountConnectionInput,
  AccountCreateInput,
  AccountPublic,
  ComposePayload,
  ConnectionTestResult,
  MessageDetail,
  NewMailEvent,
  SearchQuery,
  SendMailResult,
  SyncStatusEvent,
  ThreadSummary
} from '@shared/types'
import type { DatabaseContext } from '../db'
import { ImapAccountWorker, testImapConnection } from './imapService'
import { classifyMailError, sendViaSmtp, testSmtpConnection } from './smtpService'
import { getPresetById } from './providerPresets'
import { seedDemoAccount } from './demoSeed'
import { buildSnippet } from '../db/repositories/messageRepo'

export interface SyncManagerEvents {
  onSyncStatus(event: SyncStatusEvent): void
  onNewMail(event: NewMailEvent): void
}

export class SyncManager {
  private workers = new Map<string, ImapAccountWorker>()
  private statuses = new Map<string, SyncStatusEvent>()

  constructor(
    private readonly db: DatabaseContext,
    private readonly attachmentsDir: string,
    private readonly events: SyncManagerEvents
  ) {
    fs.mkdirSync(attachmentsDir, { recursive: true })
  }

  private emitStatus(ev: SyncStatusEvent): void {
    this.statuses.set(ev.accountId, ev)
    this.events.onSyncStatus(ev)
  }

  getStatuses(): Record<string, SyncStatusEvent> {
    const out: Record<string, SyncStatusEvent> = {}
    for (const [k, v] of this.statuses.entries()) out[k] = v
    return out
  }

  async startAllAccounts(): Promise<void> {
    const accounts = this.db.accounts.list()
    for (const acc of accounts) {
      if (acc.isDemo) {
        this.emitStatus({ accountId: acc.id, status: 'idle', lastSyncedAt: Date.now() })
        continue
      }
      void this.syncAccount(acc.id).then(() => {
        void this.ensureWorker(acc.id)?.startIdle()
      })
    }
  }

  private ensureWorker(accountId: string): ImapAccountWorker | null {
    const existing = this.workers.get(accountId)
    if (existing) return existing

    const acc = this.db.accounts.getWithSecret(accountId)
    if (!acc || acc.isDemo) return null

    const worker = new ImapAccountWorker(acc, this.db, this.attachmentsDir, {
      onNewArrival: (folderId, count, latestSubject, latestFrom) => {
        this.events.onNewMail({
          accountId,
          folderId,
          count,
          latestSubject,
          latestFrom
        })
      },
      onStatusChange: (status, message) => {
        this.emitStatus({ accountId, status, message, lastSyncedAt: Date.now() })
      }
    })
    this.workers.set(accountId, worker)
    return worker
  }

  async testConnection(input: AccountConnectionInput): Promise<ConnectionTestResult> {
    const [imapRes, smtpRes] = await Promise.all([
      testImapConnection(input),
      testSmtpConnection(input)
    ])

    const ok = imapRes.ok && smtpRes.ok
    const errorParts: string[] = []
    if (!imapRes.ok) errorParts.push(`IMAP 오류: ${imapRes.error}`)
    if (!smtpRes.ok) errorParts.push(`SMTP 오류: ${smtpRes.error}`)

    return {
      ok,
      imapOk: imapRes.ok,
      smtpOk: smtpRes.ok,
      error: errorParts.length > 0 ? errorParts.join(' / ') : undefined,
      details: ok ? 'IMAP 및 SMTP 연결이 모두 정상 확인되었습니다.' : undefined
    }
  }

  async addAccount(input: AccountCreateInput): Promise<AccountPublic> {
    const account = this.db.accounts.create(input)
    // Trigger initial sync + IDLE asynchronously so UI transitions smoothly
    void this.syncAccount(account.id).then(() => {
      void this.ensureWorker(account.id)?.startIdle()
    })
    return account
  }

  enableDemoAccount(): AccountPublic {
    const acc = seedDemoAccount(this.db, this.attachmentsDir)
    this.emitStatus({ accountId: acc.id, status: 'idle', lastSyncedAt: Date.now() })
    return acc
  }

  async removeAccount(accountId: string): Promise<void> {
    const worker = this.workers.get(accountId)
    if (worker) {
      await worker.dispose()
      this.workers.delete(accountId)
    }
    this.statuses.delete(accountId)
    this.db.accounts.delete(accountId)
  }

  async syncAccount(accountId: string): Promise<void> {
    const acc = this.db.accounts.getById(accountId)
    if (!acc) return
    if (acc.isDemo) {
      this.emitStatus({ accountId, status: 'idle', lastSyncedAt: Date.now() })
      return
    }

    const worker = this.ensureWorker(accountId)
    if (!worker) return

    this.emitStatus({ accountId, status: 'syncing', message: '폴더 및 메일 동기화 중...' })
    try {
      const folders = await worker.syncFolders()
      // Prioritize inbox first, then sent/drafts/others
      const ordered = [...folders].sort((a, b) => {
        if (a.specialUse === 'inbox') return -1
        if (b.specialUse === 'inbox') return 1
        return 0
      })

      for (const f of ordered.slice(0, 8)) {
        await worker.syncFolder(f, f.specialUse === 'inbox' ? 80 : 30)
      }

      // Flush any offline queued outbox messages
      await this.flushOutbox(accountId)

      this.emitStatus({ accountId, status: 'idle', lastSyncedAt: Date.now() })
    } catch (err) {
      this.emitStatus({
        accountId,
        status: 'error',
        message: classifyMailError(err),
        lastSyncedAt: Date.now()
      })
    }
  }

  async syncFolder(folderId: string): Promise<void> {
    const folder = this.db.folders.getById(folderId)
    if (!folder) return
    const acc = this.db.accounts.getById(folder.accountId)
    if (!acc || acc.isDemo) {
      this.emitStatus({ accountId: folder.accountId, folderId, status: 'idle', lastSyncedAt: Date.now() })
      return
    }

    const worker = this.ensureWorker(folder.accountId)
    if (!worker) return

    this.emitStatus({ accountId: folder.accountId, folderId, status: 'syncing' })
    try {
      await worker.syncFolder(folder, 80)
      this.emitStatus({
        accountId: folder.accountId,
        folderId,
        status: 'idle',
        lastSyncedAt: Date.now()
      })
    } catch (err) {
      this.emitStatus({
        accountId: folder.accountId,
        folderId,
        status: 'error',
        message: classifyMailError(err)
      })
    }
  }

  async getThreadWithBodies(threadId: string, accountId: string): Promise<MessageDetail[]> {
    const details = this.db.messages.getThreadMessages(threadId, accountId)
    const acc = this.db.accounts.getById(accountId)

    if (!acc || acc.isDemo) {
      return details
    }

    const missing = details.filter((m) => !m.bodyDownloaded && m.uid > 0)
    if (missing.length > 0) {
      const worker = this.ensureWorker(accountId)
      if (worker) {
        for (const m of missing) {
          const folder = this.db.folders.getById(m.folderId)
          if (!folder) continue
          try {
            await worker.fetchFullMessage(folder, m.id, m.uid)
          } catch (err) {
            console.warn(`[SyncManager] on-demand fetch failed for ${m.id}:`, err)
          }
        }
        return this.db.messages.getThreadMessages(threadId, accountId)
      }
    }

    return details
  }

  async markRead(messageIds: string[], isRead: boolean): Promise<void> {
    const rows = this.db.messages.getMessagesByIds(messageIds)
    // Optimistic local update
    this.db.messages.markRead(messageIds, isRead)

    // Group by account+folder for IMAP sync
    const grouped = new Map<string, { accountId: string; folderId: string; uids: number[] }>()
    for (const r of rows) {
      const key = `${r.account_id}::${r.folder_id}`
      const g = grouped.get(key) ?? { accountId: r.account_id, folderId: r.folder_id, uids: [] }
      if (r.uid > 0) g.uids.push(r.uid)
      grouped.set(key, g)
    }

    for (const g of grouped.values()) {
      const worker = this.ensureWorker(g.accountId)
      const folder = this.db.folders.getById(g.folderId)
      if (worker && folder && g.uids.length > 0) {
        void worker.updateFlags(folder, g.uids, '\\Seen', isRead).catch((e) => {
          console.warn('[SyncManager] markRead remote sync failed:', e)
        })
      }
    }
  }

  async toggleFlag(messageIds: string[], isFlagged: boolean): Promise<void> {
    const rows = this.db.messages.getMessagesByIds(messageIds)
    this.db.messages.toggleFlag(messageIds, isFlagged)

    const grouped = new Map<string, { accountId: string; folderId: string; uids: number[] }>()
    for (const r of rows) {
      const key = `${r.account_id}::${r.folder_id}`
      const g = grouped.get(key) ?? { accountId: r.account_id, folderId: r.folder_id, uids: [] }
      if (r.uid > 0) g.uids.push(r.uid)
      grouped.set(key, g)
    }

    for (const g of grouped.values()) {
      const worker = this.ensureWorker(g.accountId)
      const folder = this.db.folders.getById(g.folderId)
      if (worker && folder && g.uids.length > 0) {
        void worker.updateFlags(folder, g.uids, '\\Flagged', isFlagged).catch((e) => {
          console.warn('[SyncManager] toggleFlag remote sync failed:', e)
        })
      }
    }
  }

  async moveMessages(messageIds: string[], targetFolderId: string): Promise<void> {
    const rows = this.db.messages.getMessagesByIds(messageIds)
    const targetFolder = this.db.folders.getById(targetFolderId)
    if (!targetFolder) return

    this.db.messages.moveMessages(messageIds, targetFolderId)

    const bySource = new Map<string, { accountId: string; folderId: string; uids: number[] }>()
    for (const r of rows) {
      if (r.folder_id === targetFolderId) continue
      const key = `${r.account_id}::${r.folder_id}`
      const g = bySource.get(key) ?? { accountId: r.account_id, folderId: r.folder_id, uids: [] }
      if (r.uid > 0) g.uids.push(r.uid)
      bySource.set(key, g)
    }

    for (const g of bySource.values()) {
      const worker = this.ensureWorker(g.accountId)
      const srcFolder = this.db.folders.getById(g.folderId)
      if (worker && srcFolder && g.uids.length > 0) {
        void worker.moveMessages(srcFolder, targetFolder, g.uids).catch((e) => {
          console.warn('[SyncManager] moveMessages remote sync failed:', e)
        })
      }
    }
  }

  async deleteMessages(messageIds: string[], permanent = false): Promise<void> {
    const rows = this.db.messages.getMessagesByIds(messageIds)
    if (rows.length === 0) return

    // Soft delete: move to Trash unless already in Trash or permanent=true
    const toMoveTrash = new Map<string, string[]>()
    const toPermanentDelete: typeof rows = []

    for (const r of rows) {
      const folder = this.db.folders.getById(r.folder_id)
      const trash = this.db.folders.findBySpecialUse(r.account_id, 'trash')
      if (!permanent && trash && folder && folder.id !== trash.id) {
        const list = toMoveTrash.get(trash.id) ?? []
        list.push(r.id)
        toMoveTrash.set(trash.id, list)
      } else {
        toPermanentDelete.push(r)
      }
    }

    for (const [trashId, ids] of toMoveTrash.entries()) {
      await this.moveMessages(ids, trashId)
    }

    if (toPermanentDelete.length > 0) {
      this.db.messages.deleteMessages(toPermanentDelete.map((r) => r.id))
      const bySource = new Map<string, { accountId: string; folderId: string; uids: number[] }>()
      for (const r of toPermanentDelete) {
        const key = `${r.account_id}::${r.folder_id}`
        const g = bySource.get(key) ?? { accountId: r.account_id, folderId: r.folder_id, uids: [] }
        if (r.uid > 0) g.uids.push(r.uid)
        bySource.set(key, g)
      }
      for (const g of bySource.values()) {
        const worker = this.ensureWorker(g.accountId)
        const srcFolder = this.db.folders.getById(g.folderId)
        if (worker && srcFolder && g.uids.length > 0) {
          void worker.deleteMessages(srcFolder, g.uids).catch((e) => {
            console.warn('[SyncManager] permanent delete remote sync failed:', e)
          })
        }
      }
    }
  }

  saveDraft(payload: ComposePayload): string {
    const acc = this.db.accounts.getById(payload.accountId)
    if (!acc) throw new Error('Account not found')
    let draftsFolder = this.db.folders.findBySpecialUse(payload.accountId, 'drafts')
    if (!draftsFolder) {
      draftsFolder = this.db.folders.upsert({
        accountId: payload.accountId,
        remotePath: 'Drafts',
        name: '임시보관함',
        specialUse: 'drafts'
      })
    }

    const existing = payload.draftId ? this.db.messages.getMessageById(payload.draftId) : undefined
    const uid = existing ? existing.uid : -Math.floor(Date.now() % 1_000_000_000)

    const id = this.db.messages.upsertMessage({
      id: existing?.id,
      accountId: payload.accountId,
      folderId: draftsFolder.id,
      uid,
      inReplyTo: payload.inReplyTo ?? null,
      references: payload.references ?? [],
      subject: payload.subject || '(제목 없음)',
      fromName: acc.displayName,
      fromAddress: acc.email,
      to: payload.to,
      cc: payload.cc,
      bcc: payload.bcc,
      textBody: payload.textBody,
      htmlBody: payload.htmlBody,
      snippet: buildSnippet(payload.textBody),
      dateTs: Date.now(),
      isRead: true,
      isFlagged: false,
      isDraft: true,
      hasAttachments: payload.attachments.length > 0,
      bodyDownloaded: true,
      sizeBytes: Buffer.byteLength(payload.htmlBody || payload.textBody, 'utf8')
    })

    if (payload.attachments.length > 0) {
      this.db.messages.replaceAttachments(
        id,
        payload.attachments.map((a) => ({
          filename: a.filename,
          contentType: a.contentType,
          sizeBytes: a.sizeBytes,
          localPath: a.path ?? null,
          isInline: false
        }))
      )
    }

    this.db.folders.recalculateCounts(draftsFolder.id)
    return id
  }

  async sendMail(payload: ComposePayload): Promise<SendMailResult> {
    const acc = this.db.accounts.getWithSecret(payload.accountId)
    if (!acc) return { ok: false, error: '계정을 찾을 수 없습니다.' }

    let sentFolder = this.db.folders.findBySpecialUse(acc.id, 'sent')
    if (!sentFolder) {
      sentFolder = this.db.folders.upsert({
        accountId: acc.id,
        remotePath: 'Sent',
        name: '보낸편지함',
        specialUse: 'sent'
      })
    }

    const saveLocalSent = (messageIdHeader: string): void => {
      const msgId = this.db.messages.upsertMessage({
        accountId: acc.id,
        folderId: sentFolder!.id,
        uid: -Math.floor(Date.now() % 1_000_000_000) - Math.floor(Math.random() * 100),
        messageIdHeader,
        inReplyTo: payload.inReplyTo ?? null,
        references: payload.references ?? [],
        subject: payload.subject || '(제목 없음)',
        fromName: acc.displayName,
        fromAddress: acc.email,
        to: payload.to,
        cc: payload.cc,
        bcc: payload.bcc,
        textBody: payload.textBody,
        htmlBody: payload.htmlBody,
        snippet: buildSnippet(payload.textBody),
        dateTs: Date.now(),
        isRead: true,
        isFlagged: false,
        isDraft: false,
        hasAttachments: payload.attachments.length > 0,
        bodyDownloaded: true,
        sizeBytes: Buffer.byteLength(payload.htmlBody || payload.textBody, 'utf8')
      })

      if (payload.attachments.length > 0) {
        this.db.messages.replaceAttachments(
          msgId,
          payload.attachments.map((a) => ({
            filename: a.filename,
            contentType: a.contentType,
            sizeBytes: a.sizeBytes,
            localPath: a.path ?? null,
            isInline: false
          }))
        )
      }

      if (payload.draftId) {
        this.db.messages.deleteMessages([payload.draftId])
      }
      this.db.folders.recalculateCounts(sentFolder!.id)
    }

    // Demo mode: simulate instant local send
    if (acc.isDemo) {
      const fakeMsgId = `<demo-${randomUUID()}@fluentmail.demo>`
      saveLocalSent(fakeMsgId)
      return { ok: true, messageId: fakeMsgId }
    }

    try {
      const dispatched = await sendViaSmtp(acc, payload)
      saveLocalSent(dispatched.messageId)

      // Append to IMAP Sent folder if provider doesn't automatically store sent mail
      const preset = getPresetById(acc.providerPreset)
      if (!preset?.autoSavesSent) {
        const worker = this.ensureWorker(acc.id)
        if (worker && sentFolder) {
          void worker.appendMessage(sentFolder, dispatched.rawMime, ['\\Seen']).catch((e) => {
            console.warn('[SyncManager] IMAP APPEND to Sent failed:', e)
          })
        }
      }

      return { ok: true, messageId: dispatched.messageId }
    } catch (err) {
      const errMsg = classifyMailError(err)
      // Queue in outbox on network outage so mail isn't lost
      if (errMsg.includes('호스트') || errMsg.includes('시간이 초과') || errMsg.includes('네트워크')) {
        this.db.messages.enqueueOutbox(acc.id, JSON.stringify(payload), errMsg)
        return {
          ok: false,
          queuedOffline: true,
          error: '오프라인 상태입니다. 메일을 발송 대기열에 저장했으며 재연결 시 자동 발송됩니다.'
        }
      }
      return { ok: false, error: errMsg }
    }
  }

  private async flushOutbox(accountId: string): Promise<void> {
    const items = this.db.messages.listOutbox(accountId)
    for (const item of items) {
      try {
        const payload = JSON.parse(item.payloadJson) as ComposePayload
        const res = await this.sendMail(payload)
        if (res.ok) {
          this.db.messages.removeOutbox(item.id)
        }
      } catch {
        // leave queued for next sync
      }
    }
  }

  async searchMessages(query: SearchQuery, conversationView = true): Promise<ThreadSummary[]> {
    // Optionally pull matching remote IMAP messages into local cache first
    if (query.includeRemote && query.folderId) {
      const folder = this.db.folders.getById(query.folderId)
      if (folder) {
        const worker = this.ensureWorker(folder.accountId)
        if (worker) {
          try {
            const uids = await worker.remoteSearch(folder, query)
            for (const uid of uids.slice(0, 15)) {
              const existing = this.db.adapter.get<{ id: string; body_downloaded: number }>(
                `SELECT id, body_downloaded FROM messages WHERE account_id = ? AND folder_id = ? AND uid = ?`,
                [folder.accountId, folder.id, uid]
              )
              if (existing && !existing.body_downloaded) {
                await worker.fetchFullMessage(folder, existing.id, uid)
              }
            }
          } catch (err) {
            console.warn('[SyncManager] remoteSearch failed:', err)
          }
        }
      }
    }

    return this.db.messages.searchMessages(query, conversationView)
  }

  async ensureAttachmentOnDisk(attachmentId: string): Promise<string> {
    const att = this.db.messages.getAttachmentById(attachmentId)
    if (!att) throw new Error('첨부파일 정보를 찾을 수 없습니다.')
    if (att.localPath && fs.existsSync(att.localPath)) {
      return att.localPath
    }

    const msg = this.db.messages.getMessageById(att.messageId)
    if (!msg) throw new Error('원본 메일을 찾을 수 없습니다.')
    const folder = this.db.folders.getById(msg.folder_id)
    const worker = this.ensureWorker(msg.account_id)

    if (!folder || !worker || msg.uid <= 0) {
      throw new Error('첨부파일을 다운로드할 수 없습니다.')
    }

    await worker.fetchFullMessage(folder, msg.id, msg.uid)
    const refreshed = this.db.messages.listAttachmentsForMessage(msg.id).find(
      (a) => a.filename === att.filename && a.localPath && fs.existsSync(a.localPath)
    )
    if (!refreshed?.localPath) {
      throw new Error('서버에서 첨부파일을 가져오지 못했습니다.')
    }
    return refreshed.localPath
  }

  async disposeAll(): Promise<void> {
    await Promise.all(Array.from(this.workers.values()).map((w) => w.dispose()))
    this.workers.clear()
  }
}
