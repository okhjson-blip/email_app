import { randomUUID } from 'crypto'
import type { Folder, FolderSpecialUse, Label, LabelCreateInput } from '@shared/types'
import type { ISqliteAdapter } from '../sqliteAdapter'

interface FolderRow {
  id: string
  account_id: string
  remote_path: string
  name: string
  special_use: string
  delimiter: string
  parent_path: string | null
  uid_validity: number
  last_synced_uid: number
  unread_count: number
  total_count: number
  is_favorite: number
}

interface LabelRow {
  id: string
  account_id: string
  name: string
  color_hex: string
}

const SPECIAL_USE_ORDER: Record<FolderSpecialUse, number> = {
  inbox: 0,
  drafts: 1,
  sent: 2,
  archive: 3,
  junk: 4,
  trash: 5,
  custom: 6
}

function mapFolder(row: FolderRow): Folder {
  return {
    id: row.id,
    accountId: row.account_id,
    remotePath: row.remote_path,
    name: row.name,
    specialUse: (row.special_use as FolderSpecialUse) || 'custom',
    delimiter: row.delimiter || '/',
    parentPath: row.parent_path,
    uidValidity: Number(row.uid_validity),
    lastSyncedUid: Number(row.last_synced_uid),
    unreadCount: Number(row.unread_count),
    totalCount: Number(row.total_count),
    isFavorite: Boolean(row.is_favorite)
  }
}

export class FolderRepository {
  constructor(private readonly db: ISqliteAdapter) {}

  list(accountId?: string): Folder[] {
    const rows = accountId
      ? this.db.all<FolderRow>(`SELECT * FROM folders WHERE account_id = ?`, [accountId])
      : this.db.all<FolderRow>(`SELECT * FROM folders`)
    return rows.map(mapFolder).sort((a, b) => {
      if (a.accountId !== b.accountId) return a.accountId.localeCompare(b.accountId)
      const orderDiff =
        (SPECIAL_USE_ORDER[a.specialUse] ?? 99) - (SPECIAL_USE_ORDER[b.specialUse] ?? 99)
      if (orderDiff !== 0) return orderDiff
      return a.remotePath.localeCompare(b.remotePath)
    })
  }

  getById(id: string): Folder | null {
    const row = this.db.get<FolderRow>(`SELECT * FROM folders WHERE id = ?`, [id])
    return row ? mapFolder(row) : null
  }

  findBySpecialUse(accountId: string, specialUse: FolderSpecialUse): Folder | null {
    const row = this.db.get<FolderRow>(
      `SELECT * FROM folders WHERE account_id = ? AND special_use = ? LIMIT 1`,
      [accountId, specialUse]
    )
    return row ? mapFolder(row) : null
  }

  upsert(input: {
    id?: string
    accountId: string
    remotePath: string
    name: string
    specialUse: FolderSpecialUse
    delimiter?: string
    parentPath?: string | null
    isFavorite?: boolean
  }): Folder {
    const existing = this.db.get<FolderRow>(
      `SELECT * FROM folders WHERE account_id = ? AND remote_path = ?`,
      [input.accountId, input.remotePath]
    )

    if (existing) {
      this.db.run(
        `UPDATE folders SET name = ?, special_use = ?, delimiter = ?, parent_path = ? WHERE id = ?`,
        [
          input.name,
          input.specialUse,
          input.delimiter ?? existing.delimiter,
          input.parentPath !== undefined ? input.parentPath : existing.parent_path,
          existing.id
        ]
      )
      return this.getById(existing.id)!
    }

    const id = input.id ?? `fld_${randomUUID().slice(0, 12)}`
    const defaultFav = input.isFavorite ?? (input.specialUse === 'inbox' || input.specialUse === 'sent')
    this.db.run(
      `INSERT INTO folders (
        id, account_id, remote_path, name, special_use, delimiter, parent_path, is_favorite
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.accountId,
        input.remotePath,
        input.name,
        input.specialUse,
        input.delimiter ?? '/',
        input.parentPath ?? null,
        defaultFav ? 1 : 0
      ]
    )
    return this.getById(id)!
  }

  updateSyncMeta(folderId: string, uidValidity: number, lastSyncedUid: number): void {
    this.db.run(
      `UPDATE folders SET uid_validity = ?, last_synced_uid = ? WHERE id = ?`,
      [uidValidity, lastSyncedUid, folderId]
    )
  }

  toggleFavorite(folderId: string, isFavorite: boolean): void {
    this.db.run(`UPDATE folders SET is_favorite = ? WHERE id = ?`, [isFavorite ? 1 : 0, folderId])
  }

  recalculateCounts(folderId: string): void {
    const counts = this.db.get<{ total: number; unread: number }>(
      `SELECT
        COUNT(*) as total,
        COALESCE(SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END), 0) as unread
       FROM messages WHERE folder_id = ?`,
      [folderId]
    )
    this.db.run(
      `UPDATE folders SET total_count = ?, unread_count = ? WHERE id = ?`,
      [Number(counts?.total ?? 0), Number(counts?.unread ?? 0), folderId]
    )
  }

  // Labels
  listLabels(accountId?: string): Label[] {
    const rows = accountId
      ? this.db.all<LabelRow>(`SELECT * FROM labels WHERE account_id = ? ORDER BY name ASC`, [
          accountId
        ])
      : this.db.all<LabelRow>(`SELECT * FROM labels ORDER BY name ASC`)
    return rows.map((r) => ({
      id: r.id,
      accountId: r.account_id,
      name: r.name,
      colorHex: r.color_hex
    }))
  }

  createLabel(input: LabelCreateInput): Label {
    const id = `lbl_${randomUUID().slice(0, 12)}`
    this.db.run(
      `INSERT INTO labels (id, account_id, name, color_hex) VALUES (?, ?, ?, ?)`,
      [id, input.accountId, input.name.trim(), input.colorHex]
    )
    return { id, accountId: input.accountId, name: input.name.trim(), colorHex: input.colorHex }
  }

  deleteLabel(labelId: string): void {
    this.db.run(`DELETE FROM labels WHERE id = ?`, [labelId])
  }
}
