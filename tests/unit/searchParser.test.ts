import { describe, expect, it } from 'vitest'
import { parseSearchString, serializeSearchQuery } from '../../src/shared/searchParser'

describe('searchParser', () => {
  it('parses structured operators, quoted values, dates, and Korean free text', () => {
    const q = parseSearchString(
      'from:박지연 subject:"UX 리뷰" has:attachment is:unread is:flagged label:프로젝트 after:2026-12-01 before:2026-12-31 벤치마크'
    )
    expect(q.from).toBe('박지연')
    expect(q.subject).toBe('UX 리뷰')
    expect(q.hasAttachment).toBe(true)
    expect(q.isUnread).toBe(true)
    expect(q.isFlagged).toBe(true)
    expect(q.label).toBe('프로젝트')
    expect(q.afterTs).toBeTypeOf('number')
    expect(q.beforeTs).toBeTypeOf('number')
    expect(q.text).toBe('벤치마크')
  })

  it('serializes structured SearchQuery back to a valid query string', () => {
    const raw = serializeSearchQuery({
      from: 'kim@company.kr',
      subject: '주간 보고서',
      hasAttachment: true,
      isUnread: true,
      text: '일정'
    })
    expect(raw).toBe('from:kim@company.kr subject:"주간 보고서" has:attachment is:unread 일정')

    const reparsed = parseSearchString(raw)
    expect(reparsed.from).toBe('kim@company.kr')
    expect(reparsed.subject).toBe('주간 보고서')
    expect(reparsed.hasAttachment).toBe(true)
    expect(reparsed.isUnread).toBe(true)
    expect(reparsed.text).toBe('일정')
  })
})
