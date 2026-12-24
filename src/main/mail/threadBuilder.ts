import { createHash } from 'crypto'

const SUBJECT_PREFIX_REGEX =
  /^\s*(?:(?:re|fw|fwd|aw|sv|답장|전달)\s*(?:\[\d+\])?:\s*|\[(?:외부|external|ext|spam)\]\s*)+/i

export function normalizeSubject(subject: string | null | undefined): string {
  if (!subject) return ''
  let current = subject.trim()
  let prev = ''
  while (current !== prev) {
    prev = current
    current = current.replace(SUBJECT_PREFIX_REGEX, '').trim()
  }
  return current.replace(/\s+/g, ' ').toLowerCase()
}

export function normalizeMessageId(id: string | null | undefined): string | null {
  if (!id) return null
  const cleaned = id.trim().replace(/^<+|>+$/g, '').trim().toLowerCase()
  return cleaned.length > 0 ? cleaned : null
}

export function parseReferencesHeader(
  references: string | string[] | null | undefined
): string[] {
  if (!references) return []
  const raw = Array.isArray(references) ? references.join(' ') : references
  const matches = raw.match(/<[^>]+>/g)
  if (matches && matches.length > 0) {
    return matches
      .map((m) => normalizeMessageId(m))
      .filter((v): v is string => v !== null)
  }
  return raw
    .split(/[\s,]+/)
    .map((m) => normalizeMessageId(m))
    .filter((v): v is string => v !== null)
}

export interface ThreadCandidateMessage {
  accountId: string
  messageIdHeader: string | null
  inReplyTo: string | null
  references: string[]
  subject: string
  participants: string[]
  dateTs: number
}

export interface ThreadLookup {
  findThreadIdByMessageIds(accountId: string, messageIds: string[]): string | null
  findThreadIdBySubjectAndParticipant(
    accountId: string,
    normalizedSubject: string,
    participants: string[],
    aroundDateTs: number
  ): string | null
}

export function createDeterministicThreadId(accountId: string, seed: string): string {
  const hash = createHash('sha256')
    .update(`${accountId}::${seed}`)
    .digest('hex')
    .slice(0, 20)
  return `thr_${hash}`
}

export function resolveThreadId(
  msg: ThreadCandidateMessage,
  lookup: ThreadLookup
): string {
  const relatedIds: string[] = []
  const inReplyToNorm = normalizeMessageId(msg.inReplyTo)
  if (inReplyToNorm) relatedIds.push(inReplyToNorm)

  for (let i = msg.references.length - 1; i >= 0; i--) {
    const refNorm = normalizeMessageId(msg.references[i])
    if (refNorm && !relatedIds.includes(refNorm)) {
      relatedIds.push(refNorm)
    }
  }

  const selfNorm = normalizeMessageId(msg.messageIdHeader)
  if (selfNorm && !relatedIds.includes(selfNorm)) {
    relatedIds.push(selfNorm)
  }

  // 1. Primary RFC 5322 header match (In-Reply-To / References)
  if (relatedIds.length > 0) {
    const found = lookup.findThreadIdByMessageIds(msg.accountId, relatedIds)
    if (found) return found
  }

  // 2. Fallback: normalized subject + overlapping participant within 30 days
  const normSubj = normalizeSubject(msg.subject)
  if (normSubj.length >= 2) {
    const lowerParticipants = Array.from(
      new Set(msg.participants.map((p) => p.trim().toLowerCase()).filter(Boolean))
    )
    const foundBySubject = lookup.findThreadIdBySubjectAndParticipant(
      msg.accountId,
      normSubj,
      lowerParticipants,
      msg.dateTs
    )
    if (foundBySubject) return foundBySubject
  }

  // 3. New thread seed (prefer root reference, then self message-id, then subject+date)
  const rootSeed =
    (msg.references.length > 0 ? normalizeMessageId(msg.references[0]) : null) ??
    inReplyToNorm ??
    selfNorm ??
    `${normSubj || 'no-subject'}::${msg.dateTs}`

  return createDeterministicThreadId(msg.accountId, rootSeed)
}
