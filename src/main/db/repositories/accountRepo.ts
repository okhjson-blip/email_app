import { randomUUID } from 'crypto'
import type {
  AccountCreateInput,
  AccountPublic,
  AccountProviderPreset,
  AccountUpdateInput,
  AppSettings
} from '@shared/types'
import type { ISqliteAdapter } from '../sqliteAdapter'
import type { ICredentialStore } from '../../security/credentialStore'

interface AccountRow {
  id: string
  email: string
  display_name: string
  provider_preset: string
  imap_host: string
  imap_port: number
  imap_secure: number
  smtp_host: string
  smtp_port: number
  smtp_secure: number
  encrypted_password: Uint8Array | null
  signature_html: string
  is_demo: number
  created_at: string
}

export interface AccountWithSecret extends AccountPublic {
  password: string
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  density: 'cozy',
  conversationView: true,
  undoSendSeconds: 7,
  blockExternalImages: true,
  trustedSenders: []
}

function mapAccountRow(row: AccountRow): AccountPublic {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    providerPreset: row.provider_preset as AccountProviderPreset,
    imapHost: row.imap_host,
    imapPort: Number(row.imap_port),
    imapSecure: Boolean(row.imap_secure),
    smtpHost: row.smtp_host,
    smtpPort: Number(row.smtp_port),
    smtpSecure: Boolean(row.smtp_secure),
    signatureHtml: row.signature_html ?? '',
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at
  }
}

export class AccountRepository {
  constructor(
    private readonly db: ISqliteAdapter,
    private readonly creds: ICredentialStore
  ) {}

  list(): AccountPublic[] {
    const rows = this.db.all<AccountRow>(
      `SELECT * FROM accounts ORDER BY is_demo ASC, created_at ASC`
    )
    return rows.map(mapAccountRow)
  }

  getById(id: string): AccountPublic | null {
    const row = this.db.get<AccountRow>(`SELECT * FROM accounts WHERE id = ?`, [id])
    return row ? mapAccountRow(row) : null
  }

  getByEmail(email: string): AccountPublic | null {
    const row = this.db.get<AccountRow>(
      `SELECT * FROM accounts WHERE LOWER(email) = LOWER(?)`,
      [email.trim()]
    )
    return row ? mapAccountRow(row) : null
  }

  getWithSecret(id: string): AccountWithSecret | null {
    const row = this.db.get<AccountRow>(`SELECT * FROM accounts WHERE id = ?`, [id])
    if (!row) return null
    return {
      ...mapAccountRow(row),
      password: this.creds.decrypt(row.encrypted_password)
    }
  }

  create(input: AccountCreateInput, options?: { isDemo?: boolean; id?: string }): AccountPublic {
    const id = options?.id ?? `acc_${randomUUID().slice(0, 12)}`
    const now = new Date().toISOString()
    const encrypted = input.password ? this.creds.encrypt(input.password) : null
    const isDemo = options?.isDemo ? 1 : 0

    this.db.run(
      `INSERT INTO accounts (
        id, email, display_name, provider_preset,
        imap_host, imap_port, imap_secure,
        smtp_host, smtp_port, smtp_secure,
        encrypted_password, signature_html, is_demo, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.email.trim(),
        input.displayName.trim() || input.email.trim(),
        input.providerPreset,
        input.imapHost.trim(),
        input.imapPort,
        input.imapSecure ? 1 : 0,
        input.smtpHost.trim(),
        input.smtpPort,
        input.smtpSecure ? 1 : 0,
        encrypted,
        input.signatureHtml ?? '',
        isDemo,
        now
      ]
    )

    return this.getById(id)!
  }

  update(input: AccountUpdateInput): AccountPublic {
    const existing = this.db.get<AccountRow>(`SELECT * FROM accounts WHERE id = ?`, [input.id])
    if (!existing) throw new Error(`Account not found: ${input.id}`)

    const encrypted =
      input.password !== undefined
        ? this.creds.encrypt(input.password)
        : existing.encrypted_password

    this.db.run(
      `UPDATE accounts SET
        display_name = ?,
        signature_html = ?,
        encrypted_password = ?,
        imap_host = ?,
        imap_port = ?,
        imap_secure = ?,
        smtp_host = ?,
        smtp_port = ?,
        smtp_secure = ?
      WHERE id = ?`,
      [
        input.displayName ?? existing.display_name,
        input.signatureHtml ?? existing.signature_html,
        encrypted,
        input.imapHost ?? existing.imap_host,
        input.imapPort ?? existing.imap_port,
        input.imapSecure !== undefined ? (input.imapSecure ? 1 : 0) : existing.imap_secure,
        input.smtpHost ?? existing.smtp_host,
        input.smtpPort ?? existing.smtp_port,
        input.smtpSecure !== undefined ? (input.smtpSecure ? 1 : 0) : existing.smtp_secure,
        input.id
      ]
    )

    return this.getById(input.id)!
  }

  delete(id: string): void {
    this.db.run(`DELETE FROM accounts WHERE id = ?`, [id])
  }

  getSettings(): AppSettings {
    const rows = this.db.all<{ key: string; value: string }>(`SELECT key, value FROM settings`)
    const map = new Map(rows.map((r) => [r.key, r.value]))
    const parseJson = <T>(key: string, fallback: T): T => {
      const v = map.get(key)
      if (!v) return fallback
      try {
        return JSON.parse(v) as T
      } catch {
        return fallback
      }
    }

    return {
      theme: parseJson('theme', DEFAULT_SETTINGS.theme),
      density: parseJson('density', DEFAULT_SETTINGS.density),
      conversationView: parseJson('conversationView', DEFAULT_SETTINGS.conversationView),
      undoSendSeconds: parseJson('undoSendSeconds', DEFAULT_SETTINGS.undoSendSeconds),
      blockExternalImages: parseJson('blockExternalImages', DEFAULT_SETTINGS.blockExternalImages),
      trustedSenders: parseJson('trustedSenders', DEFAULT_SETTINGS.trustedSenders)
    }
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.db.transaction(() => {
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) continue
        this.db.run(
          `INSERT INTO settings (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [key, JSON.stringify(value)]
        )
      }
    })
    return this.getSettings()
  }
}
