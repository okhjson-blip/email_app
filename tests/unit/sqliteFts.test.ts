import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { createDatabaseContext, type DatabaseContext } from '../../src/main/db'
import type { ICredentialStore } from '../../src/main/security/credentialStore'
import { seedDemoAccount } from '../../src/main/mail/demoSeed'
import { parseSearchString } from '../../src/shared/searchParser'

const mockCredStore: ICredentialStore = {
  encrypt: (plain) => Buffer.from(plain, 'utf8'),
  decrypt: (buf) => (buf ? Buffer.from(buf).toString('utf8') : '')
}

describe('SQLite Database + FTS5 Korean Search + Demo Seed', () => {
  let ctx: DatabaseContext | null = null
  let tmpDir = ''

  afterEach(() => {
    ctx?.close()
    ctx = null
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it('initializes SQLite, seeds demo threads, and supports Korean substring & operator search', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluentmail-test-'))
    ctx = await createDatabaseContext(':memory:', mockCredStore)

    const acc = seedDemoAccount(ctx, path.join(tmpDir, 'attachments'))
    expect(acc.isDemo).toBe(true)

    const folders = ctx.folders.list(acc.id)
    const inbox = folders.find((f) => f.specialUse === 'inbox')!
    expect(inbox).toBeDefined()
    expect(inbox.unreadCount).toBe(3)

    // Verify conversation thread grouping in Inbox (Thread 1 has 3 inbox messages + 1 sent message = 4 in full thread)
    const inboxThreads = ctx.messages.listThreads({
      folderId: inbox.id,
      conversationView: true
    })
    const uxThread = inboxThreads.find((t) => t.subject.includes('UX 리뷰'))!
    expect(uxThread).toBeDefined()
    expect(uxThread.messageCount).toBe(3) // 3 messages live in inbox
    expect(uxThread.unreadCount).toBe(1)

    // Full thread detail across folders returns all 4 messages chronologically
    const fullThread = ctx.messages.getThreadMessages(uxThread.threadId, acc.id)
    expect(fullThread).toHaveLength(4)
    expect(fullThread[0].attachments).toHaveLength(1)

    // Korean substring search (3+ chars via FTS5 trigram and 2 chars via LIKE fallback)
    const q3 = parseSearchString('클라우드')
    const res3 = ctx.messages.searchMessages(q3, true)
    expect(res3.some((t) => t.subject.includes('견적서'))).toBe(true)

    const q2 = parseSearchString('견적')
    const res2 = ctx.messages.searchMessages(q2, true)
    expect(res2.some((t) => t.subject.includes('견적서'))).toBe(true)

    // Combined operator search
    const qOp = parseSearchString('from:정서윤 has:attachment is:flagged')
    const resOp = ctx.messages.searchMessages(qOp, true)
    expect(resOp).toHaveLength(1)
    expect(resOp[0].subject).toContain('견적서')

    // Mark read updates folder unread counts accurately
    ctx.messages.markRead(uxThread.messageIds, true)
    const updatedInbox = ctx.folders.getById(inbox.id)!
    expect(updatedInbox.unreadCount).toBe(2)

    // Contact autocomplete returns seeded senders
    const contacts = ctx.messages.suggestContacts('jiyeon', acc.id)
    expect(contacts.some((c) => c.address === 'jiyeon.park@company.kr')).toBe(true)
  })
})
