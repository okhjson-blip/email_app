import fs from 'fs'
import path from 'path'

export type SqlParam = string | number | bigint | Uint8Array | null

export interface SqlRunResult {
  changes: number
  lastInsertRowid: number | bigint
}

export interface ISqliteAdapter {
  readonly engineName: 'node:sqlite' | 'sql.js'
  exec(sql: string): void
  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): T | undefined
  all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): T[]
  run(sql: string, params?: SqlParam[]): SqlRunResult
  transaction<T>(fn: () => T): T
  flush(): void
  close(): void
}

interface NodeSqliteStatement {
  get(...params: SqlParam[]): unknown
  all(...params: SqlParam[]): unknown[]
  run(...params: SqlParam[]): { changes: number | bigint; lastInsertRowid: number | bigint }
}

interface NodeSqliteDatabase {
  exec(sql: string): void
  prepare(sql: string): NodeSqliteStatement
  close(): void
}

class NodeSqliteAdapter implements ISqliteAdapter {
  readonly engineName = 'node:sqlite' as const
  private db: NodeSqliteDatabase

  constructor(db: NodeSqliteDatabase) {
    this.db = db
  }

  exec(sql: string): void {
    this.db.exec(sql)
  }

  get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): T | undefined {
    const stmt = this.db.prepare(sql)
    const row = stmt.get(...params)
    return row as T | undefined
  }

  all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): T[] {
    const stmt = this.db.prepare(sql)
    return stmt.all(...params) as T[]
  }

  run(sql: string, params: SqlParam[] = []): SqlRunResult {
    const stmt = this.db.prepare(sql)
    const res = stmt.run(...params)
    return {
      changes: Number(res.changes),
      lastInsertRowid: res.lastInsertRowid
    }
  }

  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (err) {
      try {
        this.db.exec('ROLLBACK')
      } catch {
        // ignore rollback error
      }
      throw err
    }
  }

  flush(): void {
    // Native SQLite writes directly to disk
  }

  close(): void {
    this.db.close()
  }
}

interface SqlJsStatement {
  bind(params?: SqlParam[]): boolean
  step(): boolean
  getAsObject(): Record<string, unknown>
  free(): void
}

interface SqlJsDatabase {
  run(sql: string, params?: SqlParam[]): void
  exec(sql: string): unknown[]
  prepare(sql: string): SqlJsStatement
  getRowsModified(): number
  export(): Uint8Array
  close(): void
}

class SqlJsAdapter implements ISqliteAdapter {
  readonly engineName = 'sql.js' as const
  private db: SqlJsDatabase
  private dbPath: string | null
  private dirty = false
  private flushTimer: NodeJS.Timeout | null = null
  private inTransaction = false

  constructor(db: SqlJsDatabase, dbPath: string | null) {
    this.db = db
    this.dbPath = dbPath
  }

  private scheduleFlush(): void {
    if (!this.dbPath || this.dbPath === ':memory:') return
    this.dirty = true
    if (this.inTransaction) return
    if (this.flushTimer) clearTimeout(this.flushTimer)
    this.flushTimer = setTimeout(() => {
      this.flush()
    }, 300)
  }

  exec(sql: string): void {
    this.db.run(sql)
    this.scheduleFlush()
  }

  get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): T | undefined {
    const stmt = this.db.prepare(sql)
    try {
      if (params.length > 0) stmt.bind(params)
      if (!stmt.step()) return undefined
      return stmt.getAsObject() as T
    } finally {
      stmt.free()
    }
  }

  all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): T[] {
    const stmt = this.db.prepare(sql)
    const rows: T[] = []
    try {
      if (params.length > 0) stmt.bind(params)
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T)
      }
      return rows
    } finally {
      stmt.free()
    }
  }

  run(sql: string, params: SqlParam[] = []): SqlRunResult {
    this.db.run(sql, params)
    const changes = this.db.getRowsModified()
    const row = this.get<{ id: number }>('SELECT last_insert_rowid() as id')
    this.scheduleFlush()
    return {
      changes,
      lastInsertRowid: row?.id ?? 0
    }
  }

  transaction<T>(fn: () => T): T {
    this.inTransaction = true
    this.db.run('BEGIN')
    try {
      const result = fn()
      this.db.run('COMMIT')
      this.inTransaction = false
      this.scheduleFlush()
      return result
    } catch (err) {
      try {
        this.db.run('ROLLBACK')
      } catch {
        // ignore rollback error
      }
      this.inTransaction = false
      throw err
    }
  }

  flush(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }
    if (!this.dirty || !this.dbPath || this.dbPath === ':memory:') return
    const dir = path.dirname(this.dbPath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    const data = this.db.export()
    const tmpPath = `${this.dbPath}.tmp`
    fs.writeFileSync(tmpPath, Buffer.from(data))
    fs.renameSync(tmpPath, this.dbPath)
    this.dirty = false
  }

  close(): void {
    this.flush()
    this.db.close()
  }
}

export async function openSqliteDatabase(dbPath: string): Promise<ISqliteAdapter> {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
  }

  // 1. Prefer built-in node:sqlite (zero C++ native rebuilds)
  try {
    const proc = process as unknown as {
      getBuiltinModule?: (id: string) => { DatabaseSync: new (location: string) => NodeSqliteDatabase } | undefined
    }
    const mod =
      proc.getBuiltinModule?.('node:sqlite') ??
      ((await import('node:sqlite')) as unknown as {
        DatabaseSync: new (location: string) => NodeSqliteDatabase
      })
    if (mod?.DatabaseSync) {
      const db = new mod.DatabaseSync(dbPath)
      if (dbPath !== ':memory:') {
        db.exec('PRAGMA journal_mode = WAL;')
      }
      db.exec('PRAGMA foreign_keys = ON;')
      return new NodeSqliteAdapter(db)
    }
  } catch (err) {
    console.warn('[SQLite] node:sqlite unavailable, falling back to sql.js WASM:', err)
  }

  // 2. Fallback: sql.js pure WASM SQLite
  const initSqlJs = (await import('sql.js')).default
  const SQL = await initSqlJs()
  const existing =
    dbPath !== ':memory:' && fs.existsSync(dbPath) ? fs.readFileSync(dbPath) : undefined
  const db = new SQL.Database(existing) as unknown as SqlJsDatabase
  db.run('PRAGMA foreign_keys = ON;')
  return new SqlJsAdapter(db, dbPath === ':memory:' ? null : dbPath)
}
