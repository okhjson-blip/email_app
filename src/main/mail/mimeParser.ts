import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import type { Readable } from 'stream'
import { simpleParser, type AddressObject, type ParsedMail } from 'mailparser'
import iconv from 'iconv-lite'
import type { EmailAddress } from '@shared/types'
import { buildSnippet, type AttachmentInsertInput } from '../db/repositories/messageRepo'
import { parseReferencesHeader } from './threadBuilder'

export interface ParsedEmailResult {
  messageIdHeader: string | null
  inReplyTo: string | null
  references: string[]
  subject: string
  fromName: string
  fromAddress: string
  to: EmailAddress[]
  cc: EmailAddress[]
  bcc: EmailAddress[]
  dateTs: number
  textBody: string
  htmlBody: string | null
  snippet: string
  attachments: AttachmentInsertInput[]
}

function extractAddresses(addrObj: AddressObject | AddressObject[] | undefined): EmailAddress[] {
  if (!addrObj) return []
  const list = Array.isArray(addrObj) ? addrObj : [addrObj]
  const out: EmailAddress[] = []
  for (const item of list) {
    for (const v of item.value ?? []) {
      if (v.address) {
        out.push({ name: v.name || v.address, address: v.address })
      }
    }
  }
  return out
}

export function decodeLegacyKoreanCharset(buf: Buffer, charset?: string | null): string {
  const cs = (charset || '').toLowerCase().trim()
  if (
    cs === 'euc-kr' ||
    cs === 'ks_c_5601-1987' ||
    cs === 'cp949' ||
    cs === 'ms949' ||
    cs === 'x-windows-949'
  ) {
    return iconv.decode(buf, 'cp949')
  }
  if (cs && iconv.encodingExists(cs)) {
    return iconv.decode(buf, cs)
  }
  return buf.toString('utf8')
}

function sanitizeFilename(name: string): string {
  const base = path.basename(name || 'attachment')
  return base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 180) || 'attachment'
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function parseMimeSource(
  source: Buffer | Readable,
  options?: {
    attachmentsDir?: string
    accountId?: string
    messageId?: string
    saveAttachmentsToDisk?: boolean
  }
): Promise<ParsedEmailResult> {
  const parsed: ParsedMail = await simpleParser(source, {
    skipImageLinks: true
  })

  const fromList = extractAddresses(parsed.from)
  const from = fromList[0] ?? { name: '', address: '' }
  const to = extractAddresses(parsed.to)
  const cc = extractAddresses(parsed.cc)
  const bcc = extractAddresses(parsed.bcc)

  const htmlBody = typeof parsed.html === 'string' && parsed.html.trim().length > 0 ? parsed.html : null
  const textBody = parsed.text?.trim() || (htmlBody ? stripHtmlToText(htmlBody) : '')
  const snippet = buildSnippet(textBody)

  const attachments: AttachmentInsertInput[] = []
  const saveDir =
    options?.saveAttachmentsToDisk && options.attachmentsDir && options.accountId && options.messageId
      ? path.join(options.attachmentsDir, options.accountId, options.messageId)
      : null

  if (saveDir && (parsed.attachments?.length ?? 0) > 0) {
    fs.mkdirSync(saveDir, { recursive: true })
  }

  for (const att of parsed.attachments ?? []) {
    const id = `att_${randomUUID().slice(0, 12)}`
    const safeName = sanitizeFilename(att.filename || `file-${id.slice(-4)}`)
    const isInline = att.contentDisposition === 'inline' && Boolean(att.cid)
    let localPath: string | null = null

    if (saveDir && att.content && (isInline || att.content.length <= 25 * 1024 * 1024)) {
      localPath = path.join(saveDir, `${id}_${safeName}`)
      fs.writeFileSync(localPath, att.content)
    }

    attachments.push({
      id,
      filename: safeName,
      contentType: att.contentType || 'application/octet-stream',
      sizeBytes: att.size || att.content?.length || 0,
      contentId: att.cid ? att.cid.replace(/^<|>$/g, '') : null,
      isInline,
      localPath
    })
  }

  return {
    messageIdHeader: parsed.messageId ?? null,
    inReplyTo: parsed.inReplyTo ?? null,
    references: parseReferencesHeader(parsed.references),
    subject: parsed.subject?.trim() || '(제목 없음)',
    fromName: from.name,
    fromAddress: from.address,
    to,
    cc,
    bcc,
    dateTs: parsed.date ? parsed.date.getTime() : Date.now(),
    textBody,
    htmlBody,
    snippet,
    attachments
  }
}
