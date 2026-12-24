import fs from 'fs'
import net from 'net'
import os from 'os'
import path from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { createDatabaseContext, type DatabaseContext } from '../../src/main/db'
import type { ICredentialStore } from '../../src/main/security/credentialStore'
import { SyncManager } from '../../src/main/mail/syncManager'

const mockCredStore: ICredentialStore = {
  encrypt: (plain) => Buffer.from(plain, 'utf8'),
  decrypt: (buf) => (buf ? Buffer.from(buf).toString('utf8') : '')
}

const SAMPLE_RAW_MIME = [
  'From: "이도현" <dohyun@local.test>',
  'To: "김민수" <minsu@local.test>',
  'Subject: =?UTF-8?B?7Iuk7KCcIElNQVAg7Jew64+ZIO2FjOyKpO2KuA==?=',
  'Date: Wed, 23 Dec 2026 07:00:00 +0000',
  'Message-ID: <imap-live-001@local.test>',
  'MIME-Version: 1.0',
  'Content-Type: text/html; charset="utf-8"',
  '',
  '<p>안녕하세요! 실제 <strong>IMAP4rev1 소켓</strong>으로 수신된 테스트 메일입니다.</p>'
].join('\r\n')

interface LocalTestServers {
  imapPort: number
  smtpPort: number
  receivedSmtpMail: string[]
  appendedSentMail: string[]
  flagStoreCommands: string[]
  close(): Promise<void>
}

async function startLocalImapAndSmtpServers(
  validUser: string,
  validPass: string
): Promise<LocalTestServers> {
  const receivedSmtpMail: string[] = []
  const appendedSentMail: string[] = []
  const flagStoreCommands: string[] = []

  // 1. Minimal RFC 5321 SMTP server over TCP
  const smtpServer = net.createServer((socket) => {
    let buffer = ''
    let inData = false
    let authStage: 'none' | 'login-user' | 'login-pass' = 'none'
    let authUser = ''
    let dataAccum = ''

    const send = (line: string) => socket.write(`${line}\r\n`)
    send('220 localhost ESMTP FluentMail-Test')

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      while (true) {
        if (inData) {
          const endIdx = buffer.indexOf('\r\n.\r\n')
          if (endIdx === -1) return
          dataAccum += buffer.slice(0, endIdx)
          buffer = buffer.slice(endIdx + 5)
          inData = false
          receivedSmtpMail.push(dataAccum)
          dataAccum = ''
          send('250 2.0.0 OK queued')
          continue
        }

        const nl = buffer.indexOf('\r\n')
        if (nl === -1) return
        const line = buffer.slice(0, nl)
        buffer = buffer.slice(nl + 2)

        if (authStage === 'login-user') {
          authUser = Buffer.from(line.trim(), 'base64').toString('utf8')
          authStage = 'login-pass'
          send('334 UGFzc3dvcmQ6')
          continue
        }
        if (authStage === 'login-pass') {
          const pass = Buffer.from(line.trim(), 'base64').toString('utf8')
          authStage = 'none'
          if (authUser === validUser && pass === validPass) {
            send('235 2.7.0 Authentication successful')
          } else {
            send('535 5.7.8 Authentication credentials invalid')
          }
          continue
        }

        const upper = line.toUpperCase()
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          send('250-localhost')
          send('250-AUTH PLAIN LOGIN')
          send('250 OK')
        } else if (upper.startsWith('AUTH PLAIN')) {
          const token = line.slice('AUTH PLAIN'.length).trim()
          const decoded = Buffer.from(token, 'base64').toString('utf8').split('\0')
          const u = decoded[1] ?? ''
          const p = decoded[2] ?? ''
          if (u === validUser && p === validPass) {
            send('235 2.7.0 Authentication successful')
          } else {
            send('535 5.7.8 Authentication credentials invalid')
          }
        } else if (upper.startsWith('AUTH LOGIN')) {
          authStage = 'login-user'
          send('334 VXNlcm5hbWU6')
        } else if (upper.startsWith('MAIL FROM:')) {
          send('250 2.1.0 OK')
        } else if (upper.startsWith('RCPT TO:')) {
          send('250 2.1.5 OK')
        } else if (upper === 'DATA') {
          inData = true
          send('354 End data with <CR><LF>.<CR><LF>')
        } else if (upper === 'RSET' || upper === 'NOOP') {
          send('250 OK')
        } else if (upper === 'QUIT') {
          send('221 Bye')
          socket.end()
        } else {
          send('250 OK')
        }
      }
    })
  })

  // 2. Minimal RFC 3501 IMAP4rev1 server over TCP
  const imapServer = net.createServer((socket) => {
    let rawBuf = Buffer.alloc(0)
    let pendingLiteral: { tag: string; size: number } | null = null
    let pendingAuthTag: string | null = null
    let inIdleTag: string | null = null
    let currentFolder = 'INBOX'
    let msgFlags = ['\\Recent']

    const send = (line: string) => socket.write(`${line}\r\n`)
    send('* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN SASL-IR IDLE SPECIAL-USE] FluentMail-Test IMAP ready')

    const handleCommandLine = (line: string) => {
      if (pendingAuthTag) {
        const authTag = pendingAuthTag
        pendingAuthTag = null
        const decoded = Buffer.from(line.trim(), 'base64').toString('utf8').split('\0')
        if (decoded[1] === validUser && decoded[2] === validPass) {
          send(`${authTag} OK AUTHENTICATE completed`)
        } else {
          send(`${authTag} NO [AUTHENTICATIONFAILED] Invalid credentials`)
        }
        return
      }
      if (inIdleTag) {
        if (line.trim().toUpperCase() === 'DONE') {
          send(`${inIdleTag} OK IDLE terminated`)
          inIdleTag = null
        }
        return
      }

      const spaceIdx = line.indexOf(' ')
      if (spaceIdx === -1) return
      const tag = line.slice(0, spaceIdx)
      const rest = line.slice(spaceIdx + 1).trim()
      const upper = rest.toUpperCase()

      if (upper.startsWith('CAPABILITY')) {
        send('* CAPABILITY IMAP4rev1 AUTH=PLAIN SASL-IR IDLE SPECIAL-USE')
        send(`${tag} OK CAPABILITY completed`)
      } else if (upper.startsWith('LOGIN ')) {
        const m = rest.match(/^LOGIN\s+"?([^"\s]+)"?\s+"?([^"\s]+)"?$/i)
        if (m && m[1] === validUser && m[2] === validPass) {
          send(`${tag} OK LOGIN completed`)
        } else {
          send(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials`)
        }
      } else if (upper.startsWith('AUTHENTICATE PLAIN')) {
        const parts = rest.split(/\s+/)
        if (parts.length >= 3) {
          const decoded = Buffer.from(parts[2], 'base64').toString('utf8').split('\0')
          if (decoded[1] === validUser && decoded[2] === validPass) {
            send(`${tag} OK AUTHENTICATE completed`)
            return
          }
          send(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials`)
          return
        }
        pendingAuthTag = tag
        send('+ ')
      } else if (upper.startsWith('ID ')) {
        send('* ID NIL')
        send(`${tag} OK ID completed`)
      } else if (upper.startsWith('NAMESPACE')) {
        send('* NAMESPACE (("" "/")) NIL NIL')
        send(`${tag} OK NAMESPACE completed`)
      } else if (upper.startsWith('LIST ')) {
        send('* LIST (\\HasNoChildren \\Inbox) "/" "INBOX"')
        send('* LIST (\\HasNoChildren \\Sent) "/" "Sent"')
        send('* LIST (\\HasNoChildren \\Trash) "/" "Trash"')
        send(`${tag} OK LIST completed`)
      } else if (upper.startsWith('SELECT ') || upper.startsWith('EXAMINE ')) {
        const m = rest.match(/^(?:SELECT|EXAMINE)\s+"?([^"]+)"?/i)
        currentFolder = m ? m[1] : 'INBOX'
        const exists = currentFolder.toUpperCase() === 'INBOX' ? 1 : appendedSentMail.length
        send(`* ${exists} EXISTS`)
        send('* 0 RECENT')
        send('* OK [UIDVALIDITY 1001] UIDs valid')
        send(`* OK [UIDNEXT ${exists + 10}] Predicted next UID`)
        send('* FLAGS (\\Answered \\Flagged \\Deleted \\Seen \\Draft)')
        send(`${tag} OK [READ-WRITE] SELECT completed`)
      } else if (upper.startsWith('FETCH ') || upper.startsWith('UID FETCH ')) {
        const rawBytes = Buffer.from(SAMPLE_RAW_MIME, 'utf8')
        if (upper.includes('BODY.PEEK[]') || upper.includes('BODY[]')) {
          socket.write(
            `* 1 FETCH (UID 101 FLAGS (${msgFlags.join(' ')}) BODY[] {${rawBytes.length}}\r\n`
          )
          socket.write(rawBytes)
          socket.write(')\r\n')
        } else {
          const headerBytes = Buffer.from('References: \r\n\r\n', 'utf8')
          const env =
            '("Wed, 23 Dec 2026 07:00:00 +0000" "=?UTF-8?B?7Iuk7KCcIElNQVAg7Jew64+ZIO2FjOyKpO2KuA==?=" ' +
            '(("이도현" NIL "dohyun" "local.test")) (("이도현" NIL "dohyun" "local.test")) ' +
            '(("이도현" NIL "dohyun" "local.test")) (("김민수" NIL "minsu" "local.test")) ' +
            'NIL NIL NIL "<imap-live-001@local.test>")'
          socket.write(
            `* 1 FETCH (UID 101 FLAGS (${msgFlags.join(' ')}) RFC822.SIZE ${rawBytes.length} ` +
              `INTERNALDATE "23-Dec-2026 07:00:00 +0000" ENVELOPE ${env} ` +
              `BODYSTRUCTURE ("TEXT" "HTML" ("CHARSET" "utf-8") NIL NIL "8BIT" ${rawBytes.length} 1) ` +
              `BODY[HEADER.FIELDS (REFERENCES)] {${headerBytes.length}}\r\n`
          )
          socket.write(headerBytes)
          socket.write(')\r\n')
        }
        send(`${tag} OK FETCH completed`)
      } else if (upper.startsWith('UID STORE ')) {
        flagStoreCommands.push(rest)
        if (upper.includes('+FLAGS') && upper.includes('\\SEEN')) {
          if (!msgFlags.includes('\\Seen')) msgFlags.push('\\Seen')
        }
        send(`* 1 FETCH (UID 101 FLAGS (${msgFlags.join(' ')}))`)
        send(`${tag} OK STORE completed`)
      } else if (upper.startsWith('APPEND ')) {
        const litMatch = rest.match(/\{(\d+)\+?\}\s*$/)
        if (litMatch) {
          pendingLiteral = { tag, size: Number(litMatch[1]) }
          if (!rest.includes('+}')) {
            send('+ Ready for literal data')
          }
        } else {
          send(`${tag} OK APPEND completed`)
        }
      } else if (upper === 'IDLE') {
        inIdleTag = tag
        send('+ idling')
      } else if (upper === 'NOOP') {
        send(`${tag} OK NOOP completed`)
      } else if (upper === 'LOGOUT') {
        send('* BYE Logging out')
        send(`${tag} OK LOGOUT completed`)
        socket.end()
      } else {
        send(`${tag} OK completed`)
      }
    }

    socket.on('data', (chunk) => {
      rawBuf = Buffer.concat([rawBuf, chunk])
      while (true) {
        if (pendingLiteral) {
          // Wait for literal payload + trailing CRLF
          if (rawBuf.length < pendingLiteral.size + 2) return
          const payload = rawBuf.subarray(0, pendingLiteral.size).toString('utf8')
          rawBuf = rawBuf.subarray(pendingLiteral.size + 2)
          appendedSentMail.push(payload)
          const doneTag = pendingLiteral.tag
          pendingLiteral = null
          send(`${doneTag} OK APPEND completed`)
          continue
        }

        const idx = rawBuf.indexOf('\r\n')
        if (idx === -1) return
        const line = rawBuf.subarray(0, idx).toString('utf8')
        rawBuf = rawBuf.subarray(idx + 2)
        handleCommandLine(line)
      }
    })
  })

  await new Promise<void>((res) => imapServer.listen(0, '127.0.0.1', res))
  await new Promise<void>((res) => smtpServer.listen(0, '127.0.0.1', res))

  const imapAddr = imapServer.address() as net.AddressInfo
  const smtpAddr = smtpServer.address() as net.AddressInfo

  return {
    imapPort: imapAddr.port,
    smtpPort: smtpAddr.port,
    receivedSmtpMail,
    appendedSentMail,
    flagStoreCommands,
    close: async () => {
      await new Promise<void>((res) => imapServer.close(() => res()))
      await new Promise<void>((res) => smtpServer.close(() => res()))
    }
  }
}

describe('Real TCP IMAP4rev1 + SMTP End-to-End Integration', () => {
  let servers: LocalTestServers | null = null
  let db: DatabaseContext | null = null
  let syncManager: SyncManager | null = null
  let tmpDir = ''

  afterEach(async () => {
    await syncManager?.disposeAll()
    db?.close()
    await servers?.close()
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it('connects, rejects bad password, syncs folders & MIME bodies via ImapFlow, syncs Seen flag, and sends + appends via Nodemailer/IMAP', async () => {
    servers = await startLocalImapAndSmtpServers('minsu@local.test', 'app-pass-1234')
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluentmail-live-'))
    db = await createDatabaseContext(':memory:', mockCredStore)
    syncManager = new SyncManager(db, path.join(tmpDir, 'attachments'), {
      onSyncStatus: () => {},
      onNewMail: () => {}
    })

    // 1. Wrong password is rejected cleanly with Korean diagnostic message
    const badRes = await syncManager.testConnection({
      email: 'minsu@local.test',
      password: 'wrong-password',
      providerPreset: 'custom',
      imapHost: '127.0.0.1',
      imapPort: servers.imapPort,
      imapSecure: false,
      smtpHost: '127.0.0.1',
      smtpPort: servers.smtpPort,
      smtpSecure: false
    })
    expect(badRes.ok).toBe(false)
    expect(badRes.imapOk).toBe(false)
    expect(badRes.smtpOk).toBe(false)
    expect(badRes.error).toContain('인증에 실패')

    // 2. Valid credentials pass BOTH IMAP & SMTP live connection test
    const okRes = await syncManager.testConnection({
      email: 'minsu@local.test',
      password: 'app-pass-1234',
      providerPreset: 'custom',
      imapHost: '127.0.0.1',
      imapPort: servers.imapPort,
      imapSecure: false,
      smtpHost: '127.0.0.1',
      smtpPort: servers.smtpPort,
      smtpSecure: false
    })
    expect(okRes.ok).toBe(true)
    expect(okRes.imapOk).toBe(true)
    expect(okRes.smtpOk).toBe(true)

    // 3. Create account & run full IMAP folder + message sync
    const account = db.accounts.create({
      email: 'minsu@local.test',
      displayName: '김민수',
      password: 'app-pass-1234',
      providerPreset: 'custom',
      imapHost: '127.0.0.1',
      imapPort: servers.imapPort,
      imapSecure: false,
      smtpHost: '127.0.0.1',
      smtpPort: servers.smtpPort,
      smtpSecure: false
    })

    await syncManager.syncAccount(account.id)

    const folders = db.folders.list(account.id)
    expect(folders.some((f) => f.specialUse === 'inbox')).toBe(true)
    expect(folders.some((f) => f.specialUse === 'sent')).toBe(true)

    const inbox = folders.find((f) => f.specialUse === 'inbox')!
    const threads = db.messages.listThreads({ folderId: inbox.id, conversationView: true })
    expect(threads).toHaveLength(1)
    expect(threads[0].subject).toBe('실제 IMAP 연동 테스트')
    expect(threads[0].unreadCount).toBe(1)

    // 4. Read full MIME body downloaded over IMAP socket
    const details = await syncManager.getThreadWithBodies(threads[0].threadId, account.id)
    expect(details).toHaveLength(1)
    expect(details[0].htmlBody).toContain('실제 <strong>IMAP4rev1 소켓</strong>')

    // 5. Mark read syncs \Seen flag back to IMAP server
    await syncManager.markRead([details[0].id], true)
    await new Promise((r) => setTimeout(r, 150))
    expect(servers.flagStoreCommands.some((cmd) => cmd.includes('\\Seen'))).toBe(true)

    // 6. Send email over live SMTP socket + verify IMAP APPEND to Sent folder
    const sendRes = await syncManager.sendMail({
      accountId: account.id,
      to: [{ name: '이도현', address: 'dohyun@local.test' }],
      cc: [],
      bcc: [],
      subject: 'Re: 실제 IMAP 연동 테스트',
      htmlBody: '<p>회신 테스트입니다!</p>',
      textBody: '회신 테스트입니다!',
      inReplyTo: '<imap-live-001@local.test>',
      references: ['<imap-live-001@local.test>'],
      attachments: []
    })
    expect(sendRes.ok).toBe(true)
    await new Promise((r) => setTimeout(r, 200))
    expect(servers.receivedSmtpMail).toHaveLength(1)
    expect(servers.receivedSmtpMail[0]).toContain('In-Reply-To: <imap-live-001@local.test>')
    expect(servers.appendedSentMail).toHaveLength(1)
  })
})
