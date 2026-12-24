import { describe, expect, it } from 'vitest'
import iconv from 'iconv-lite'
import { decodeLegacyKoreanCharset, parseMimeSource } from '../../src/main/mail/mimeParser'

describe('mimeParser', () => {
  it('decodes legacy EUC-KR / CP949 Korean buffers without mojibake', () => {
    const original = '안녕하세요! 2026년 4분기 사내 메일 테스트입니다.'
    const encoded = iconv.encode(original, 'cp949')
    expect(decodeLegacyKoreanCharset(encoded, 'euc-kr')).toBe(original)
    expect(decodeLegacyKoreanCharset(encoded, 'ks_c_5601-1987')).toBe(original)
  })

  it('parses RFC 5322 UTF-8 MIME email with threading headers and attachment', async () => {
    const rawMime = [
      'From: "박지연" <jiyeon@company.kr>',
      'To: "김민수" <minsu@company.kr>',
      'Subject: =?UTF-8?B?7YWM7Iqk7Yq4IOuplOydvA==?=',
      'Message-ID: <msg-test-2@company.kr>',
      'In-Reply-To: <msg-test-1@company.kr>',
      'References: <msg-test-0@company.kr> <msg-test-1@company.kr>',
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="BOUNDARY123"',
      '',
      '--BOUNDARY123',
      'Content-Type: text/plain; charset="utf-8"',
      '',
      '안녕하세요, 첨부파일 확인 부탁드립니다.',
      '--BOUNDARY123',
      'Content-Type: text/plain; name="report.txt"',
      'Content-Disposition: attachment; filename="report.txt"',
      '',
      'Quarterly metrics content',
      '--BOUNDARY123--'
    ].join('\r\n')

    const parsed = await parseMimeSource(Buffer.from(rawMime, 'utf8'))
    expect(parsed.subject).toBe('테스트 메일')
    expect(parsed.fromAddress).toBe('jiyeon@company.kr')
    expect(parsed.inReplyTo).toBe('<msg-test-1@company.kr>')
    expect(parsed.references).toEqual(['msg-test-0@company.kr', 'msg-test-1@company.kr'])
    expect(parsed.textBody).toContain('첨부파일 확인 부탁드립니다')
    expect(parsed.attachments).toHaveLength(1)
    expect(parsed.attachments[0].filename).toBe('report.txt')
  })
})
