import { describe, expect, it } from 'vitest'
import {
  normalizeMessageId,
  normalizeSubject,
  parseReferencesHeader,
  resolveThreadId,
  type ThreadLookup
} from '../../src/main/mail/threadBuilder'

describe('threadBuilder', () => {
  it('strips nested Re/Fwd/Korean prefixes when normalizing subjects', () => {
    expect(normalizeSubject('Re: Fwd: [외부] Re: 2026 Q4 출시 일정')).toBe('2026 q4 출시 일정')
    expect(normalizeSubject('답장: 전달:   견적서 검토   ')).toBe('견적서 검토')
    expect(normalizeSubject('RE[2]: Project Update')).toBe('project update')
  })

  it('normalizes Message-IDs and parses References header', () => {
    expect(normalizeMessageId(' <ABC@Example.COM> ')).toBe('abc@example.com')
    expect(parseReferencesHeader('<a@x.com> <b@x.com>\n\t<c@x.com>')).toEqual([
      'a@x.com',
      'b@x.com',
      'c@x.com'
    ])
  })

  it('groups replies by In-Reply-To / References header first', () => {
    const byMsgId = new Map<string, string>([['root@demo.kr', 'thr_existing_01']])
    const lookup: ThreadLookup = {
      findThreadIdByMessageIds: (_acc, ids) => {
        for (const id of ids) {
          const found = byMsgId.get(id)
          if (found) return found
        }
        return null
      },
      findThreadIdBySubjectAndParticipant: () => null
    }

    const threadId = resolveThreadId(
      {
        accountId: 'acc1',
        messageIdHeader: '<reply2@demo.kr>',
        inReplyTo: '<root@demo.kr>',
        references: ['<root@demo.kr>'],
        subject: 'Re: Completely Changed Subject',
        participants: ['a@demo.kr', 'b@demo.kr'],
        dateTs: Date.now()
      },
      lookup
    )

    expect(threadId).toBe('thr_existing_01')
  })

  it('falls back to normalized subject + participant when headers are missing', () => {
    const lookup: ThreadLookup = {
      findThreadIdByMessageIds: () => null,
      findThreadIdBySubjectAndParticipant: (_acc, normSubj, participants) => {
        if (normSubj === '클라우드 견적' && participants.includes('kim@demo.kr')) {
          return 'thr_subject_fallback'
        }
        return null
      }
    }

    const threadId = resolveThreadId(
      {
        accountId: 'acc1',
        messageIdHeader: '<m99@demo.kr>',
        inReplyTo: null,
        references: [],
        subject: 'Re: 클라우드 견적',
        participants: ['kim@demo.kr', 'park@demo.kr'],
        dateTs: Date.now()
      },
      lookup
    )

    expect(threadId).toBe('thr_subject_fallback')
  })
})
