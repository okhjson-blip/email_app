import nodemailer from 'nodemailer'
import type Mail from 'nodemailer/lib/mailer'
import type { AccountConnectionInput, ComposePayload, EmailAddress } from '@shared/types'
import type { AccountWithSecret } from '../db/repositories/accountRepo'

export interface SmtpDispatchResult {
  messageId: string
  rawMime: Buffer
}

function formatAddr(a: EmailAddress): string {
  return a.name && a.name !== a.address ? `"${a.name.replace(/"/g, '\\"')}" <${a.address}>` : a.address
}

export function classifyMailError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  const lower = msg.toLowerCase()
  if (
    lower.includes('invalid credentials') ||
    lower.includes('authentication failed') ||
    lower.includes('535') ||
    lower.includes('bad credentials') ||
    lower.includes('application-specific password')
  ) {
    return '인증에 실패했습니다. 이메일 주소와 앱 비밀번호(2단계 인증용)를 다시 확인해 주세요.'
  }
  if (lower.includes('enotfound') || lower.includes('eai_again')) {
    return '메일 서버 호스트를 찾을 수 없습니다. 호스트 주소와 네트워크 연결을 확인해 주세요.'
  }
  if (lower.includes('etimedout') || lower.includes('econnrefused')) {
    return '서버 연결 시간이 초과되었거나 포트가 차단되었습니다. 포트(993/465/587)와 보안(TLS/STARTTLS) 옵션을 확인해 주세요.'
  }
  if (lower.includes('wrong version number') || lower.includes('tls') || lower.includes('ssl')) {
    return 'TLS/SSL 핸드셰이크 오류가 발생했습니다. 465 포트는 SSL/TLS 켜짐, 587 포트는 STARTTLS(SSL 꺼짐)로 설정해 보세요.'
  }
  return msg
}

export async function testSmtpConnection(input: AccountConnectionInput): Promise<{ ok: boolean; error?: string }> {
  const transporter = nodemailer.createTransport({
    host: input.smtpHost,
    port: input.smtpPort,
    secure: input.smtpSecure,
    auth: {
      user: input.email,
      pass: input.password
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 12000
  })

  try {
    await transporter.verify()
    return { ok: true }
  } catch (err) {
    return { ok: false, error: classifyMailError(err) }
  } finally {
    transporter.close()
  }
}

export async function sendViaSmtp(
  account: AccountWithSecret,
  payload: ComposePayload
): Promise<SmtpDispatchResult> {
  const mailOptions: Mail.Options = {
    from: formatAddr({ name: account.displayName, address: account.email }),
    to: payload.to.map(formatAddr),
    cc: payload.cc.length > 0 ? payload.cc.map(formatAddr) : undefined,
    bcc: payload.bcc.length > 0 ? payload.bcc.map(formatAddr) : undefined,
    subject: payload.subject || '(제목 없음)',
    html: payload.htmlBody,
    text: payload.textBody,
    inReplyTo: payload.inReplyTo,
    references: payload.references && payload.references.length > 0 ? payload.references : undefined,
    attachments: payload.attachments.map((att) =>
      att.path
        ? {
            filename: att.filename,
            path: att.path,
            contentType: att.contentType
          }
        : {
            filename: att.filename,
            content: Buffer.from(att.contentBase64 || '', 'base64'),
            contentType: att.contentType
          }
    )
  }

  // First compile raw MIME buffer (for IMAP APPEND to Sent folder when provider doesn't auto-save)
  const streamTransport = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: 'windows'
  })
  const compiled = await streamTransport.sendMail(mailOptions)
  const rawMime = Buffer.isBuffer(compiled.message)
    ? compiled.message
    : Buffer.from(String(compiled.message || ''))

  // Now actually send over SMTP
  const smtpTransport = nodemailer.createTransport({
    host: account.smtpHost,
    port: account.smtpPort,
    secure: account.smtpSecure,
    auth: {
      user: account.email,
      pass: account.password
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000
  })

  try {
    const info = await smtpTransport.sendMail({
      ...mailOptions,
      messageId: compiled.messageId
    })
    return {
      messageId: info.messageId || compiled.messageId || `<${Date.now()}@${account.smtpHost}>`,
      rawMime
    }
  } finally {
    smtpTransport.close()
  }
}
