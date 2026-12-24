import type { ISqliteAdapter } from './sqliteAdapter'

export interface FtsCapabilities {
  enabled: boolean
  tokenizer: 'trigram' | 'unicode61' | 'none'
}

export function runMigrations(db: ISqliteAdapter): FtsCapabilities {
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      provider_preset TEXT NOT NULL,
      imap_host TEXT NOT NULL,
      imap_port INTEGER NOT NULL,
      imap_secure INTEGER NOT NULL DEFAULT 1,
      smtp_host TEXT NOT NULL,
      smtp_port INTEGER NOT NULL,
      smtp_secure INTEGER NOT NULL DEFAULT 1,
      encrypted_password BLOB,
      signature_html TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      remote_path TEXT NOT NULL,
      name TEXT NOT NULL,
      special_use TEXT NOT NULL DEFAULT 'custom',
      delimiter TEXT NOT NULL DEFAULT '/',
      parent_path TEXT,
      uid_validity INTEGER NOT NULL DEFAULT 0,
      last_synced_uid INTEGER NOT NULL DEFAULT 0,
      unread_count INTEGER NOT NULL DEFAULT 0,
      total_count INTEGER NOT NULL DEFAULT 0,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      UNIQUE(account_id, remote_path),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_folders_account ON folders(account_id);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      folder_id TEXT NOT NULL,
      uid INTEGER NOT NULL,
      message_id_header TEXT,
      in_reply_to TEXT,
      references_json TEXT NOT NULL DEFAULT '[]',
      thread_id TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '(제목 없음)',
      normalized_subject TEXT NOT NULL DEFAULT '',
      from_name TEXT NOT NULL DEFAULT '',
      from_address TEXT NOT NULL DEFAULT '',
      to_json TEXT NOT NULL DEFAULT '[]',
      cc_json TEXT NOT NULL DEFAULT '[]',
      bcc_json TEXT NOT NULL DEFAULT '[]',
      snippet TEXT NOT NULL DEFAULT '',
      text_body TEXT NOT NULL DEFAULT '',
      html_body TEXT,
      date_ts INTEGER NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      is_flagged INTEGER NOT NULL DEFAULT 0,
      is_draft INTEGER NOT NULL DEFAULT 0,
      has_attachments INTEGER NOT NULL DEFAULT 0,
      body_downloaded INTEGER NOT NULL DEFAULT 0,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      UNIQUE(account_id, folder_id, uid),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
      FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_folder_date ON messages(folder_id, date_ts DESC);
    CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(account_id, thread_id, date_ts ASC);
    CREATE INDEX IF NOT EXISTS idx_messages_msgid ON messages(account_id, message_id_header);
    CREATE INDEX IF NOT EXISTS idx_messages_norm_subj ON messages(account_id, normalized_subject, date_ts DESC);
    CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages(folder_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_messages_flagged ON messages(account_id, is_flagged);

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      content_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      content_id TEXT,
      is_inline INTEGER NOT NULL DEFAULT 0,
      local_path TEXT,
      FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_attachments_msg ON attachments(message_id);

    CREATE TABLE IF NOT EXISTS labels (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      name TEXT NOT NULL,
      color_hex TEXT NOT NULL,
      UNIQUE(account_id, name),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS message_labels (
      message_id TEXT NOT NULL,
      label_id TEXT NOT NULL,
      PRIMARY KEY (message_id, label_id),
      FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
      FOREIGN KEY (label_id) REFERENCES labels(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_message_labels_label ON message_labels(label_id);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outbox_queue (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      retry_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );
  `)

  // Initialize FTS5 virtual table (prefer trigram tokenizer for Korean substring search)
  const existingFts = db.get<{ sql: string }>(
    `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'messages_fts'`
  )

  if (existingFts?.sql) {
    const tokenizer = existingFts.sql.includes('trigram') ? 'trigram' : 'unicode61'
    return { enabled: true, tokenizer }
  }

  for (const tokenizer of ['trigram', 'unicode61'] as const) {
    try {
      db.exec(`
        CREATE VIRTUAL TABLE messages_fts USING fts5(
          subject,
          from_name,
          from_address,
          text_body,
          content='messages',
          content_rowid='rowid',
          tokenize='${tokenizer}'
        );

        CREATE TRIGGER messages_fts_ai AFTER INSERT ON messages BEGIN
          INSERT INTO messages_fts(rowid, subject, from_name, from_address, text_body)
          VALUES (new.rowid, new.subject, new.from_name, new.from_address, new.text_body);
        END;

        CREATE TRIGGER messages_fts_ad AFTER DELETE ON messages BEGIN
          INSERT INTO messages_fts(messages_fts, rowid, subject, from_name, from_address, text_body)
          VALUES ('delete', old.rowid, old.subject, old.from_name, old.from_address, old.text_body);
        END;

        CREATE TRIGGER messages_fts_au AFTER UPDATE OF subject, from_name, from_address, text_body ON messages BEGIN
          INSERT INTO messages_fts(messages_fts, rowid, subject, from_name, from_address, text_body)
          VALUES ('delete', old.rowid, old.subject, old.from_name, old.from_address, old.text_body);
          INSERT INTO messages_fts(rowid, subject, from_name, from_address, text_body)
          VALUES (new.rowid, new.subject, new.from_name, new.from_address, new.text_body);
        END;
      `)
      return { enabled: true, tokenizer }
    } catch {
      // Try next tokenizer or disable FTS5
      try {
        db.exec(`DROP TABLE IF EXISTS messages_fts;`)
      } catch {
        // ignore
      }
    }
  }

  return { enabled: false, tokenizer: 'none' }
}
