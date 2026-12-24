import { openSqliteDatabase, type ISqliteAdapter } from './sqliteAdapter'
import { runMigrations, type FtsCapabilities } from './migrations'
import { AccountRepository } from './repositories/accountRepo'
import { FolderRepository } from './repositories/folderRepo'
import { MessageRepository } from './repositories/messageRepo'
import type { ICredentialStore } from '../security/credentialStore'

export interface DatabaseContext {
  adapter: ISqliteAdapter
  ftsCaps: FtsCapabilities
  accounts: AccountRepository
  folders: FolderRepository
  messages: MessageRepository
  close(): void
}

export async function createDatabaseContext(
  dbPath: string,
  credStore: ICredentialStore
): Promise<DatabaseContext> {
  const adapter = await openSqliteDatabase(dbPath)
  const ftsCaps = runMigrations(adapter)
  const accounts = new AccountRepository(adapter, credStore)
  const folders = new FolderRepository(adapter)
  const messages = new MessageRepository(adapter, folders, ftsCaps)

  console.info(
    `[DB] Initialized engine=${adapter.engineName}, fts5=${ftsCaps.enabled} (${ftsCaps.tokenizer})`
  )

  return {
    adapter,
    ftsCaps,
    accounts,
    folders,
    messages,
    close: () => adapter.close()
  }
}
