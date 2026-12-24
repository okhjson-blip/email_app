import { randomUUID } from 'crypto'
import fs from 'fs'
import type {
  AttachmentMeta,
  AttachmentPreviewChip,
  ContactSuggestion,
  EmailAddress,
  Label,
  ListThreadsParams,
  MessageDetail,
  SearchQuery,
  ThreadSummary
} from '@shared/types'
import type { ISqliteAdapter, SqlParam } from '../sqliteAdapter'
import type { FtsCapabilities } from '../migrations'
import {
  normalizeMessageId,
  normalizeSubject,
  resolveThreadId,
  type ThreadLookup
} from '../../mail/threadBuilder'
import type { FolderRepository } from './folderRepo'

interface MessageRow {
  id: string
  account_id: string
  folder_id: string
  uid: number
  message_id_header: string | null
  in_reply_to: string | null
  references_json: string
  thread_id: string
  subject: string
  normalized_subject: string
  from_name: string
  from_address: string
  to_json: string
  cc_json: string
  bcc_json: string
  snippet: string
  text_body: string
  html_body: string | null
  date_ts: number
  is_read: number
  is_flagged: number
  is_draft: number
  has_attachments: number
  body_downloaded: number
  size_bytes: number
}

interface AttachmentRow {
  id: string
  message_id: string
  filename: string
  content_type: string
  size_bytes: number
  content_id: string | null
  is_inline: number
  local_path: string | null
}

interface LabelWithMessageRow {
  message_id: string
  id: string
  account_id: string
  name: string
  color_hex: string
}

export interface UpsertMessageInput {
  id?: string
  accountId: string
  folderId: string
  uid: number
  messageIdHeader?: string | null
  inReplyTo?: string | null
  references?: string[]
  threadId?: string
  subject: string
  fromName: string
  fromAddress: string
  to: EmailAddress[]
  cc?: EmailAddress[]
  bcc?: EmailAddress[]
  snippet?: string
  textBody?: string
  htmlBody?: string | null
  dateTs: number
  isRead: boolean
  isFlagged: boolean
  isDraft?: boolean
  hasAttachments?: boolean
  bodyDownloaded?: boolean
  sizeBytes?: number
}

export interface AttachmentInsertInput {
  id?: string
  filename: string
  contentType: string
  sizeBytes: number
  contentId?: string | null
  isInline?: boolean
  localPath?: string | null
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function buildSnippet(text: string | null | undefined, maxLen = 160): string {
  if (!text) return ''
  const cleaned = text.replace(/\s+/g, ' ').trim()
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned
}

function mapAttachment(row: AttachmentRow): AttachmentMeta {
  return {
    id: row.id,
    messageId: row.message_id,
    filename: row.filename,
    contentType: row.content_type,
    sizeBytes: Number(row.size_bytes),
    contentId: row.content_id,
    isInline: Boolean(row.is_inline),
    localPath: row.local_path
  }
}

export class MessageRepository {
  private readonly threadLookup: ThreadLookup

  constructor(
    private readonly db: ISqliteAdapter,
    private readonly folderRepo: FolderRepository,
    private readonly ftsCaps: FtsCapabilities
  ) {
    this.threadLookup = {
      findThreadIdByMessageIds: (accountId, messageIds) => {
        if (messageIds.length === 0) return null
        const placeholders = messageIds.map(() => '?').join(',')
        const row = this.db.get<{ thread_id: string }>(
          `SELECT thread_id FROM messages
           WHERE account_id = ? AND message_id_header IN (${placeholders})
           LIMIT 1`,
          [accountId, ...messageIds]
        )
        return row?.thread_id ?? null
      },
      findThreadIdBySubjectAndParticipant: (
        accountId,
        normalizedSubject,
        participants,
        aroundDateTs
      ) => {
        const windowMs = 30 * 24 * 60 * 60 * 1000
        const candidates = this.db.all<{
          thread_id: string
          from_address: string
          to_json: string
          cc_json: string
        }>(
          `SELECT thread_id, from_address, to_json, cc_json FROM messages
           WHERE account_id = ? AND normalized_subject = ?
             AND date_ts BETWEEN ? AND ?
           ORDER BY date_ts DESC LIMIT 10`,
          [accountId, normalizedSubject, aroundDateTs - windowMs, aroundDateTs + windowMs]
        )
        if (candidates.length === 0) return null
        const pSet = new Set(participants)
        for (const c of candidates) {
          const addrs = [
            c.from_address.toLowerCase(),
            ...safeParseJson<EmailAddress[]>(c.to_json, []).map((a) => a.address.toLowerCase()),
            ...safeParseJson<EmailAddress[]>(c.cc_json, []).map((a) => a.address.toLowerCase())
          ]
          if (addrs.some((a) => pSet.has(a))) {
            return c.thread_id
          }
        }
        return null
      }
    }
  }

  upsertMessage(input: UpsertMessageInput): string {
    const existing = this.db.get<{ id: string; thread_id: string; body_downloaded: number }>(
      `SELECT id, thread_id, body_downloaded FROM messages
       WHERE account_id = ? AND folder_id = ? AND uid = ?`,
      [input.accountId, input.folderId, input.uid]
    )

    const msgIdNorm = normalizeMessageId(input.messageIdHeader)
    const inReplyNorm = normalizeMessageId(input.inReplyTo)
    const refs = (input.references ?? [])
      .map((r) => normalizeMessageId(r))
      .filter((r): r is string => r !== null)
    const normSubj = normalizeSubject(input.subject)

    const participants = [
      input.fromAddress,
      ...input.to.map((a) => a.address),
      ...(input.cc ?? []).map((a) => a.address)
    ].filter(Boolean)

    const threadId =
      input.threadId ??
      existing?.thread_id ??
      resolveThreadId(
        {
          accountId: input.accountId,
          messageIdHeader: msgIdNorm,
          inReplyTo: inReplyNorm,
          references: refs,
          subject: input.subject,
          participants,
          dateTs: input.dateTs
        },
        this.threadLookup
      )

    const snippet = input.snippet ?? buildSnippet(input.textBody)

    if (existing) {
      const keepBody = existing.body_downloaded === 1 && !input.bodyDownloaded
      if (keepBody) {
        this.db.run(
          `UPDATE messages SET is_read = ?, is_flagged = ?, is_draft = ? WHERE id = ?`,
          [input.isRead ? 1 : 0, input.isFlagged ? 1 : 0, input.isDraft ? 1 : 0, existing.id]
        )
      } else {
        this.db.run(
          `UPDATE messages SET
            subject = ?, normalized_subject = ?, from_name = ?, from_address = ?,
            to_json = ?, cc_json = ?, bcc_json = ?, snippet = ?,
            text_body = ?, html_body = ?, date_ts = ?,
            is_read = ?, is_flagged = ?, is_draft = ?,
            has_attachments = ?, body_downloaded = ?, size_bytes = ?
           WHERE id = ?`,
          [
            input.subject || '(제목 없음)',
            normSubj,
            input.fromName,
            input.fromAddress,
            JSON.stringify(input.to),
            JSON.stringify(input.cc ?? []),
            JSON.stringify(input.bcc ?? []),
            snippet,
            input.textBody ?? '',
            input.htmlBody ?? null,
            input.dateTs,
            input.isRead ? 1 : 0,
            input.isFlagged ? 1 : 0,
            input.isDraft ? 1 : 0,
            input.hasAttachments ? 1 : 0,
            input.bodyDownloaded ? 1 : 0,
            input.sizeBytes ?? 0,
            existing.id
          ]
        )
      }
      return existing.id
    }

    const id = input.id ?? `msg_${randomUUID().slice(0, 12)}`
    this.db.run(
      `INSERT INTO messages (
        id, account_id, folder_id, uid,
        message_id_header, in_reply_to, references_json, thread_id,
        subject, normalized_subject, from_name, from_address,
        to_json, cc_json, bcc_json,
        snippet, text_body, html_body, date_ts,
        is_read, is_flagged, is_draft, has_attachments, body_downloaded, size_bytes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.accountId,
        input.folderId,
        input.uid,
        msgIdNorm,
        inReplyNorm,
        JSON.stringify(refs),
        threadId,
        input.subject || '(제목 없음)',
        normSubj,
        input.fromName,
        input.fromAddress,
        JSON.stringify(input.to),
        JSON.stringify(input.cc ?? []),
        JSON.stringify(input.bcc ?? []),
        snippet,
        input.textBody ?? '',
        input.htmlBody ?? null,
        input.dateTs,
        input.isRead ? 1 : 0,
        input.isFlagged ? 1 : 0,
        input.isDraft ? 1 : 0,
        input.hasAttachments ? 1 : 0,
        input.bodyDownloaded ? 1 : 0,
        input.sizeBytes ?? 0
      ]
    )

    return id
  }

  updateMessageBody(
    messageId: string,
    payload: {
      textBody: string
      htmlBody: string | null
      snippet: string
      attachments: AttachmentInsertInput[]
    }
  ): void {
    const nonInlineCount = payload.attachments.filter((a) => !a.isInline).length
    this.db.transaction(() => {
      this.db.run(
        `UPDATE messages SET
          text_body = ?, html_body = ?, snippet = ?,
          has_attachments = ?, body_downloaded = 1
         WHERE id = ?`,
        [
          payload.textBody,
          payload.htmlBody,
          payload.snippet,
          nonInlineCount > 0 ? 1 : 0,
          messageId
        ]
      )
      this.db.run(`DELETE FROM attachments WHERE message_id = ?`, [messageId])
      for (const att of payload.attachments) {
        const attId = att.id ?? `att_${randomUUID().slice(0, 12)}`
        this.db.run(
          `INSERT INTO attachments (
            id, message_id, filename, content_type, size_bytes, content_id, is_inline, local_path
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            attId,
            messageId,
            att.filename,
            att.contentType,
            att.sizeBytes,
            att.contentId ?? null,
            att.isInline ? 1 : 0,
            att.localPath ?? null
          ]
        )
      }
    })
  }

  replaceAttachments(messageId: string, attachments: AttachmentInsertInput[]): void {
    this.db.transaction(() => {
      this.db.run(`DELETE FROM attachments WHERE message_id = ?`, [messageId])
      for (const att of attachments) {
        const attId = att.id ?? `att_${randomUUID().slice(0, 12)}`
        this.db.run(
          `INSERT INTO attachments (
            id, message_id, filename, content_type, size_bytes, content_id, is_inline, local_path
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            attId,
            messageId,
            att.filename,
            att.contentType,
            att.sizeBytes,
            att.contentId ?? null,
            att.isInline ? 1 : 0,
            att.localPath ?? null
          ]
        )
      }
      const hasNonInline = attachments.some((a) => !a.isInline) ? 1 : 0
      this.db.run(`UPDATE messages SET has_attachments = ? WHERE id = ?`, [hasNonInline, messageId])
    })
  }

  getMessageById(messageId: string): MessageRow | undefined {
    return this.db.get<MessageRow>(`SELECT * FROM messages WHERE id = ?`, [messageId])
  }

  getMessagesByIds(messageIds: string[]): MessageRow[] {
    if (messageIds.length === 0) return []
    const placeholders = messageIds.map(() => '?').join(',')
    return this.db.all<MessageRow>(
      `SELECT * FROM messages WHERE id IN (${placeholders})`,
      messageIds
    )
  }

  getAttachmentById(attachmentId: string): AttachmentMeta | null {
    const row = this.db.get<AttachmentRow>(`SELECT * FROM attachments WHERE id = ?`, [attachmentId])
    return row ? mapAttachment(row) : null
  }

  setAttachmentLocalPath(attachmentId: string, localPath: string): void {
    this.db.run(`UPDATE attachments SET local_path = ? WHERE id = ?`, [localPath, attachmentId])
  }

  listAttachmentsForMessage(messageId: string): AttachmentMeta[] {
    const rows = this.db.all<AttachmentRow>(
      `SELECT * FROM attachments WHERE message_id = ? ORDER BY is_inline ASC, filename ASC`,
      [messageId]
    )
    return rows.map(mapAttachment)
  }

  private fetchLabelsMap(messageIds: string[]): Map<string, Label[]> {
    const map = new Map<string, Label[]>()
    if (messageIds.length === 0) return map
    const placeholders = messageIds.map(() => '?').join(',')
    const rows = this.db.all<LabelWithMessageRow>(
      `SELECT ml.message_id, l.id, l.account_id, l.name, l.color_hex
       FROM message_labels ml
       JOIN labels l ON l.id = ml.label_id
       WHERE ml.message_id IN (${placeholders})`,
      messageIds
    )
    for (const r of rows) {
      const list = map.get(r.message_id) ?? []
      list.push({
        id: r.id,
        accountId: r.account_id,
        name: r.name,
        colorHex: r.color_hex
      })
      map.set(r.message_id, list)
    }
    return map
  }

  private fetchAttachmentsPreviewMap(messageIds: string[]): Map<string, AttachmentPreviewChip[]> {
    const map = new Map<string, AttachmentPreviewChip[]>()
    if (messageIds.length === 0) return map
    const placeholders = messageIds.map(() => '?').join(',')
    const rows = this.db.all<AttachmentRow>(
      `SELECT * FROM attachments WHERE message_id IN (${placeholders}) AND is_inline = 0`,
      messageIds
    )
    for (const r of rows) {
      const list = map.get(r.message_id) ?? []
      list.push({
        id: r.id,
        filename: r.filename,
        contentType: r.content_type,
        sizeBytes: Number(r.size_bytes)
      })
      map.set(r.message_id, list)
    }
    return map
  }

  private buildThreadSummaries(
    rows: MessageRow[],
    conversationView: boolean,
    sort: ListThreadsParams['sort'] = 'date_desc'
  ): ThreadSummary[] {
    if (rows.length === 0) return []

    const msgIds = rows.map((r) => r.id)
    const labelsMap = this.fetchLabelsMap(msgIds)
    const attPreviewMap = this.fetchAttachmentsPreviewMap(msgIds)

    const groups = new Map<string, MessageRow[]>()
    for (const row of rows) {
      const key = conversationView ? `${row.account_id}::${row.thread_id}` : row.id
      const arr = groups.get(key) ?? []
      arr.push(row)
      groups.set(key, arr)
    }

    const summaries: ThreadSummary[] = []
    for (const groupRows of groups.values()) {
      groupRows.sort((a, b) => a.date_ts - b.date_ts)
      const latest = groupRows[groupRows.length - 1]
      const participantMap = new Map<string, EmailAddress>()
      const labelMap = new Map<string, Label>()
      const attPreviewList: AttachmentPreviewChip[] = []
      let unreadCount = 0
      let isFlagged = false
      let hasAttachments = false
      let totalSize = 0

      for (const m of groupRows) {
        if (m.from_address) {
          const k = m.from_address.toLowerCase()
          // Move latest sender to the end so participants[length - 1] is always the most recent sender
          participantMap.delete(k)
          participantMap.set(k, {
            name: m.from_name || m.from_address,
            address: m.from_address
          })
        }
        if (!m.is_read) unreadCount++
        if (m.is_flagged) isFlagged = true
        if (m.has_attachments) hasAttachments = true
        totalSize += Number(m.size_bytes || 0)

        for (const lbl of labelsMap.get(m.id) ?? []) {
          labelMap.set(lbl.id, lbl)
        }
        for (const att of attPreviewMap.get(m.id) ?? []) {
          if (attPreviewList.length < 3) attPreviewList.push(att)
        }
      }

      summaries.push({
        threadId: conversationView ? latest.thread_id : latest.id,
        accountId: latest.account_id,
        folderId: latest.folder_id,
        subject: latest.subject || '(제목 없음)',
        participants: Array.from(participantMap.values()),
        latestMessageId: latest.id,
        latestDateTs: Number(latest.date_ts),
        snippet: latest.snippet || buildSnippet(latest.text_body),
        messageCount: groupRows.length,
        unreadCount,
        isFlagged,
        hasAttachments,
        sizeBytes: totalSize,
        labels: Array.from(labelMap.values()),
        messageIds: groupRows.map((m) => m.id),
        attachmentsPreview: attPreviewList
      })
    }

    summaries.sort((a, b) => {
      switch (sort) {
        case 'date_asc':
          return a.latestDateTs - b.latestDateTs
        case 'from_asc': {
          const fa = (a.participants[0]?.name || a.participants[0]?.address || '').toLowerCase()
          const fb = (b.participants[0]?.name || b.participants[0]?.address || '').toLowerCase()
          return fa.localeCompare(fb)
        }
        case 'size_desc':
          return b.sizeBytes - a.sizeBytes
        case 'date_desc':
        default:
          return b.latestDateTs - a.latestDateTs
      }
    })

    return summaries
  }

  listThreads(params: ListThreadsParams): ThreadSummary[] {
    const where: string[] = []
    const sqlParams: SqlParam[] = []
    let joinSql = ''

    if (params.folderId) {
      where.push('m.folder_id = ?')
      sqlParams.push(params.folderId)
    } else if (params.specialUse) {
      joinSql += ' JOIN folders f ON f.id = m.folder_id '
      where.push('f.special_use = ?')
      sqlParams.push(params.specialUse)
    }

    if (params.accountId) {
      where.push('m.account_id = ?')
      sqlParams.push(params.accountId)
    }

    if (params.labelId) {
      joinSql += ' JOIN message_labels ml ON ml.message_id = m.id '
      where.push('ml.label_id = ?')
      sqlParams.push(params.labelId)
    }

    if (params.filter === 'unread') {
      where.push('m.is_read = 0')
    } else if (params.filter === 'flagged') {
      where.push('m.is_flagged = 1')
    } else if (params.filter === 'attachments') {
      where.push('m.has_attachments = 1')
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
    const limit = params.limit ?? 500
    const offset = params.offset ?? 0

    const rows = this.db.all<MessageRow>(
      `SELECT m.* FROM messages m ${joinSql} ${whereClause}
       ORDER BY m.date_ts DESC LIMIT ? OFFSET ?`,
      [...sqlParams, limit, offset]
    )

    return this.buildThreadSummaries(
      rows,
      params.conversationView ?? true,
      params.sort ?? 'date_desc'
    )
  }

  getThreadMessages(threadIdOrMsgId: string, accountId: string): MessageDetail[] {
    let rows = this.db.all<MessageRow>(
      `SELECT * FROM messages WHERE account_id = ? AND thread_id = ? ORDER BY date_ts ASC`,
      [accountId, threadIdOrMsgId]
    )

    // Non-conversation mode passes messageId directly
    if (rows.length === 0) {
      rows = this.db.all<MessageRow>(
        `SELECT * FROM messages WHERE account_id = ? AND id = ? ORDER BY date_ts ASC`,
        [accountId, threadIdOrMsgId]
      )
    }

    const labelsMap = this.fetchLabelsMap(rows.map((r) => r.id))

    return rows.map((row) => {
      const attachments = this.listAttachmentsForMessage(row.id)
      const inlineCidMap: Record<string, string> = {}

      for (const att of attachments) {
        if (att.isInline && att.contentId && att.localPath && fs.existsSync(att.localPath)) {
          try {
            const b64 = fs.readFileSync(att.localPath).toString('base64')
            const cleanCid = att.contentId.replace(/^<|>$/g, '')
            inlineCidMap[cleanCid] = `data:${att.contentType};base64,${b64}`
          } catch {
            // ignore broken local inline file
          }
        }
      }

      return {
        id: row.id,
        accountId: row.account_id,
        folderId: row.folder_id,
        uid: Number(row.uid),
        messageIdHeader: row.message_id_header,
        inReplyTo: row.in_reply_to,
        references: safeParseJson<string[]>(row.references_json, []),
        threadId: row.thread_id,
        subject: row.subject,
        fromName: row.from_name,
        fromAddress: row.from_address,
        to: safeParseJson<EmailAddress[]>(row.to_json, []),
        cc: safeParseJson<EmailAddress[]>(row.cc_json, []),
        bcc: safeParseJson<EmailAddress[]>(row.bcc_json, []),
        snippet: row.snippet,
        textBody: row.text_body,
        htmlBody: row.html_body,
        dateTs: Number(row.date_ts),
        isRead: Boolean(row.is_read),
        isFlagged: Boolean(row.is_flagged),
        isDraft: Boolean(row.is_draft),
        hasAttachments: Boolean(row.has_attachments),
        bodyDownloaded: Boolean(row.body_downloaded),
        sizeBytes: Number(row.size_bytes),
        labels: labelsMap.get(row.id) ?? [],
        attachments: attachments.filter((a) => !a.isInline),
        inlineCidMap
      }
    })
  }

  markRead(messageIds: string[], isRead: boolean): string[] {
    if (messageIds.length === 0) return []
    const affectedFolders = new Set<string>()
    this.db.transaction(() => {
      const rows = this.getMessagesByIds(messageIds)
      for (const r of rows) affectedFolders.add(r.folder_id)
      const placeholders = messageIds.map(() => '?').join(',')
      this.db.run(
        `UPDATE messages SET is_read = ? WHERE id IN (${placeholders})`,
        [isRead ? 1 : 0, ...messageIds]
      )
      for (const fid of affectedFolders) {
        this.folderRepo.recalculateCounts(fid)
      }
    })
    return Array.from(affectedFolders)
  }

  toggleFlag(messageIds: string[], isFlagged: boolean): void {
    if (messageIds.length === 0) return
    const placeholders = messageIds.map(() => '?').join(',')
    this.db.run(
      `UPDATE messages SET is_flagged = ? WHERE id IN (${placeholders})`,
      [isFlagged ? 1 : 0, ...messageIds]
    )
  }

  moveMessages(messageIds: string[], targetFolderId: string): void {
    if (messageIds.length === 0) return
    const affectedFolders = new Set<string>([targetFolderId])
    this.db.transaction(() => {
      const rows = this.getMessagesByIds(messageIds)
      for (const r of rows) {
        affectedFolders.add(r.folder_id)
        // Ensure unique (account_id, folder_id, uid) in target folder using negative local UID if collision
        const collision = this.db.get<{ id: string }>(
          `SELECT id FROM messages WHERE account_id = ? AND folder_id = ? AND uid = ?`,
          [r.account_id, targetFolderId, r.uid]
        )
        const nextUid = collision
          ? -Math.floor(Date.now() % 1_000_000_000) - Math.floor(Math.random() * 1000)
          : r.uid
        this.db.run(
          `UPDATE messages SET folder_id = ?, uid = ? WHERE id = ?`,
          [targetFolderId, nextUid, r.id]
        )
      }
      for (const fid of affectedFolders) {
        this.folderRepo.recalculateCounts(fid)
      }
    })
  }

  deleteMessages(messageIds: string[]): void {
    if (messageIds.length === 0) return
    const affectedFolders = new Set<string>()
    this.db.transaction(() => {
      const rows = this.getMessagesByIds(messageIds)
      for (const r of rows) affectedFolders.add(r.folder_id)
      const placeholders = messageIds.map(() => '?').join(',')
      this.db.run(`DELETE FROM messages WHERE id IN (${placeholders})`, messageIds)
      for (const fid of affectedFolders) {
        this.folderRepo.recalculateCounts(fid)
      }
    })
  }

  assignLabel(messageIds: string[], labelId: string, assign: boolean): void {
    if (messageIds.length === 0) return
    this.db.transaction(() => {
      for (const msgId of messageIds) {
        if (assign) {
          this.db.run(
            `INSERT OR IGNORE INTO message_labels (message_id, label_id) VALUES (?, ?)`,
            [msgId, labelId]
          )
        } else {
          this.db.run(
            `DELETE FROM message_labels WHERE message_id = ? AND label_id = ?`,
            [msgId, labelId]
          )
        }
      }
    })
  }

  searchMessages(query: SearchQuery, conversationView = true): ThreadSummary[] {
    const where: string[] = []
    const params: SqlParam[] = []
    let joinSql = ''

    if (query.accountId) {
      where.push('m.account_id = ?')
      params.push(query.accountId)
    }
    if (query.folderId) {
      where.push('m.folder_id = ?')
      params.push(query.folderId)
    }
    if (query.from) {
      where.push('(LOWER(m.from_name) LIKE LOWER(?) OR LOWER(m.from_address) LIKE LOWER(?))')
      const pat = `%${query.from}%`
      params.push(pat, pat)
    }
    if (query.to) {
      where.push('(LOWER(m.to_json) LIKE LOWER(?) OR LOWER(m.cc_json) LIKE LOWER(?))')
      const pat = `%${query.to}%`
      params.push(pat, pat)
    }
    if (query.subject) {
      where.push('LOWER(m.subject) LIKE LOWER(?)')
      params.push(`%${query.subject}%`)
    }
    if (query.hasAttachment) {
      where.push('m.has_attachments = 1')
    }
    if (query.isUnread === true) {
      where.push('m.is_read = 0')
    } else if (query.isUnread === false) {
      where.push('m.is_read = 1')
    }
    if (query.isFlagged) {
      where.push('m.is_flagged = 1')
    }
    if (query.afterTs !== undefined) {
      where.push('m.date_ts >= ?')
      params.push(query.afterTs)
    }
    if (query.beforeTs !== undefined) {
      where.push('m.date_ts <= ?')
      params.push(query.beforeTs)
    }
    if (query.label) {
      joinSql += ' JOIN message_labels sml ON sml.message_id = m.id JOIN labels sl ON sl.id = sml.label_id '
      where.push('LOWER(sl.name) LIKE LOWER(?)')
      params.push(`%${query.label}%`)
    }

    if (query.text && query.text.trim().length > 0) {
      const term = query.text.trim()
      const canUseFts =
        this.ftsCaps.enabled &&
        (this.ftsCaps.tokenizer === 'unicode61' || term.length >= 3)

      if (canUseFts) {
        const escaped = term.replace(/"/g, '""')
        joinSql += ' JOIN messages_fts fts ON fts.rowid = m.rowid '
        where.push('messages_fts MATCH ?')
        params.push(`"${escaped}"`)
      } else {
        const pat = `%${term}%`
        where.push(
          `(LOWER(m.subject) LIKE LOWER(?) OR LOWER(m.from_name) LIKE LOWER(?) OR LOWER(m.from_address) LIKE LOWER(?) OR LOWER(m.text_body) LIKE LOWER(?))`
        )
        params.push(pat, pat, pat, pat)
      }
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
    const rows = this.db.all<MessageRow>(
      `SELECT DISTINCT m.* FROM messages m ${joinSql} ${whereClause}
       ORDER BY m.date_ts DESC LIMIT 200`,
      params
    )

    return this.buildThreadSummaries(rows, conversationView, 'date_desc')
  }

  suggestContacts(prefix: string, accountId?: string): ContactSuggestion[] {
    const q = prefix.trim().toLowerCase()
    const rows = accountId
      ? this.db.all<{ from_name: string; from_address: string; to_json: string; cc_json: string }>(
          `SELECT from_name, from_address, to_json, cc_json FROM messages WHERE account_id = ? ORDER BY date_ts DESC LIMIT 500`,
          [accountId]
        )
      : this.db.all<{ from_name: string; from_address: string; to_json: string; cc_json: string }>(
          `SELECT from_name, from_address, to_json, cc_json FROM messages ORDER BY date_ts DESC LIMIT 500`
        )

    const counts = new Map<string, ContactSuggestion>()
    const addContact = (name: string, address: string): void => {
      const addr = address.trim().toLowerCase()
      if (!addr || !addr.includes('@')) return
      const existing = counts.get(addr)
      if (existing) {
        existing.frequency++
        if (!existing.name && name) existing.name = name
      } else {
        counts.set(addr, { name: name || addr, address: addr, frequency: 1 })
      }
    }

    for (const r of rows) {
      addContact(r.from_name, r.from_address)
      for (const a of safeParseJson<EmailAddress[]>(r.to_json, [])) addContact(a.name, a.address)
      for (const a of safeParseJson<EmailAddress[]>(r.cc_json, [])) addContact(a.name, a.address)
    }

    return Array.from(counts.values())
      .filter((c) => !q || c.address.includes(q) || c.name.toLowerCase().includes(q))
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 12)
  }

  // Offline outbox queue
  enqueueOutbox(accountId: string, payloadJson: string, errorMsg: string): string {
    const id = `out_${randomUUID().slice(0, 12)}`
    this.db.run(
      `INSERT INTO outbox_queue (id, account_id, payload_json, retry_count, last_error, created_at)
       VALUES (?, ?, ?, 1, ?, ?)`,
      [id, accountId, payloadJson, errorMsg, Date.now()]
    )
    return id
  }

  listOutbox(accountId?: string): { id: string; accountId: string; payloadJson: string }[] {
    const rows = accountId
      ? this.db.all<{ id: string; account_id: string; payload_json: string }>(
          `SELECT id, account_id, payload_json FROM outbox_queue WHERE account_id = ? ORDER BY created_at ASC`,
          [accountId]
        )
      : this.db.all<{ id: string; account_id: string; payload_json: string }>(
          `SELECT id, account_id, payload_json FROM outbox_queue ORDER BY created_at ASC`
        )
    return rows.map((r) => ({ id: r.id, accountId: r.account_id, payloadJson: r.payload_json }))
  }

  removeOutbox(id: string): void {
    this.db.run(`DELETE FROM outbox_queue WHERE id = ?`, [id])
  }
}
