import type { SearchQuery } from './types'

const TOKEN_REGEX = /(\w+):"([^"]+)"|(\w+):(\S+)|"([^"]+)"|(\S+)/g

function parseDateToTs(value: string, endOfDay = false): number | undefined {
  const trimmed = value.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return undefined
  const iso = endOfDay ? `${trimmed}T23:59:59.999` : `${trimmed}T00:00:00.000`
  const ts = Date.parse(iso)
  return Number.isNaN(ts) ? undefined : ts
}

export function parseSearchString(
  raw: string,
  defaults?: Pick<SearchQuery, 'accountId' | 'folderId' | 'includeRemote'>
): SearchQuery {
  const query: SearchQuery = {
    raw,
    accountId: defaults?.accountId,
    folderId: defaults?.folderId,
    includeRemote: defaults?.includeRemote ?? false
  }

  const freeTextParts: string[] = []
  let match: RegExpExecArray | null
  TOKEN_REGEX.lastIndex = 0

  while ((match = TOKEN_REGEX.exec(raw)) !== null) {
    const key = (match[1] ?? match[3])?.toLowerCase()
    const val = match[2] ?? match[4]
    const quotedFree = match[5]
    const plainFree = match[6]

    if (key && val !== undefined) {
      switch (key) {
        case 'from':
          query.from = val
          break
        case 'to':
          query.to = val
          break
        case 'subject':
          query.subject = val
          break
        case 'label':
        case 'category':
          query.label = val
          break
        case 'has':
          if (val.toLowerCase() === 'attachment' || val.toLowerCase() === 'attachments') {
            query.hasAttachment = true
          }
          break
        case 'is':
          if (val.toLowerCase() === 'unread') query.isUnread = true
          else if (val.toLowerCase() === 'read') query.isUnread = false
          else if (val.toLowerCase() === 'flagged' || val.toLowerCase() === 'starred') {
            query.isFlagged = true
          }
          break
        case 'after':
        case 'since': {
          const ts = parseDateToTs(val, false)
          if (ts !== undefined) query.afterTs = ts
          break
        }
        case 'before':
        case 'until': {
          const ts = parseDateToTs(val, true)
          if (ts !== undefined) query.beforeTs = ts
          break
        }
        default:
          freeTextParts.push(`${key}:${val}`)
      }
    } else if (quotedFree) {
      freeTextParts.push(quotedFree)
    } else if (plainFree) {
      freeTextParts.push(plainFree)
    }
  }

  const joined = freeTextParts.join(' ').trim()
  if (joined.length > 0) {
    query.text = joined
  }

  return query
}

function formatDateFromTs(ts: number): string {
  const d = new Date(ts)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function quoteIfNeeded(value: string): string {
  return /\s/.test(value) ? `"${value}"` : value
}

export function serializeSearchQuery(query: Partial<SearchQuery>): string {
  const parts: string[] = []
  if (query.from) parts.push(`from:${quoteIfNeeded(query.from)}`)
  if (query.to) parts.push(`to:${quoteIfNeeded(query.to)}`)
  if (query.subject) parts.push(`subject:${quoteIfNeeded(query.subject)}`)
  if (query.label) parts.push(`label:${quoteIfNeeded(query.label)}`)
  if (query.hasAttachment) parts.push('has:attachment')
  if (query.isUnread === true) parts.push('is:unread')
  if (query.isUnread === false) parts.push('is:read')
  if (query.isFlagged) parts.push('is:flagged')
  if (query.afterTs) parts.push(`after:${formatDateFromTs(query.afterTs)}`)
  if (query.beforeTs) parts.push(`before:${formatDateFromTs(query.beforeTs)}`)
  if (query.text?.trim()) parts.push(query.text.trim())
  return parts.join(' ')
}
