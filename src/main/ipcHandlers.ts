import fs from 'fs'
import path from 'path'
import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { IPC_CHANNELS, type AttachmentPreviewData, type PickedAttachmentFile } from '@shared/ipc'
import type {
  AccountConnectionInput,
  AccountCreateInput,
  AccountUpdateInput,
  AppSettings,
  ComposePayload,
  LabelCreateInput,
  ListThreadsParams,
  SearchQuery
} from '@shared/types'
import type { DatabaseContext } from './db'
import type { SyncManager } from './mail/syncManager'
import { PROVIDER_PRESETS } from './mail/providerPresets'
import { isSafeExternalUrl } from '@shared/htmlSanitizer'

function guessMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase()
  const map: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain',
    '.csv': 'text/csv',
    '.json': 'application/json',
    '.html': 'text/html',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.ppt': 'application/vnd.ms-powerpoint',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.zip': 'application/zip'
  }
  return map[ext] || 'application/octet-stream'
}

export function registerIpcHandlers(
  db: DatabaseContext,
  syncManager: SyncManager,
  getMainWindow: () => BrowserWindow | null
): void {
  // Accounts & Presets
  ipcMain.handle(IPC_CHANNELS.ACCOUNTS_PRESETS, () => PROVIDER_PRESETS)
  ipcMain.handle(IPC_CHANNELS.ACCOUNTS_LIST, () => db.accounts.list())
  ipcMain.handle(IPC_CHANNELS.ACCOUNTS_TEST, (_e, input: AccountConnectionInput) =>
    syncManager.testConnection(input)
  )
  ipcMain.handle(IPC_CHANNELS.ACCOUNTS_SAVE, (_e, input: AccountCreateInput) =>
    syncManager.addAccount(input)
  )
  ipcMain.handle(IPC_CHANNELS.ACCOUNTS_UPDATE, (_e, input: AccountUpdateInput) =>
    db.accounts.update(input)
  )
  ipcMain.handle(IPC_CHANNELS.ACCOUNTS_DELETE, (_e, accountId: string) =>
    syncManager.removeAccount(accountId)
  )
  ipcMain.handle(IPC_CHANNELS.ACCOUNTS_ENABLE_DEMO, () => syncManager.enableDemoAccount())

  // Folders & Sync
  ipcMain.handle(IPC_CHANNELS.FOLDERS_LIST, (_e, accountId?: string) =>
    db.folders.list(accountId)
  )
  ipcMain.handle(
    IPC_CHANNELS.FOLDERS_TOGGLE_FAVORITE,
    (_e, folderId: string, isFavorite: boolean) => db.folders.toggleFavorite(folderId, isFavorite)
  )
  ipcMain.handle(IPC_CHANNELS.SYNC_ACCOUNT, (_e, accountId: string) =>
    syncManager.syncAccount(accountId)
  )
  ipcMain.handle(IPC_CHANNELS.SYNC_FOLDER, (_e, folderId: string) =>
    syncManager.syncFolder(folderId)
  )
  ipcMain.handle(IPC_CHANNELS.SYNC_GET_STATUS, () => syncManager.getStatuses())

  // Messages & Threads
  ipcMain.handle(IPC_CHANNELS.MAIL_LIST_THREADS, (_e, params: ListThreadsParams) =>
    db.messages.listThreads(params)
  )
  ipcMain.handle(IPC_CHANNELS.MAIL_GET_THREAD, (_e, threadId: string, accountId: string) =>
    syncManager.getThreadWithBodies(threadId, accountId)
  )
  ipcMain.handle(IPC_CHANNELS.MAIL_MARK_READ, (_e, messageIds: string[], isRead: boolean) =>
    syncManager.markRead(messageIds, isRead)
  )
  ipcMain.handle(IPC_CHANNELS.MAIL_TOGGLE_FLAG, (_e, messageIds: string[], isFlagged: boolean) =>
    syncManager.toggleFlag(messageIds, isFlagged)
  )
  ipcMain.handle(IPC_CHANNELS.MAIL_MOVE, (_e, messageIds: string[], targetFolderId: string) =>
    syncManager.moveMessages(messageIds, targetFolderId)
  )
  ipcMain.handle(IPC_CHANNELS.MAIL_DELETE, (_e, messageIds: string[], permanent?: boolean) =>
    syncManager.deleteMessages(messageIds, Boolean(permanent))
  )
  ipcMain.handle(IPC_CHANNELS.MAIL_SEARCH, (_e, query: SearchQuery) => {
    const settings = db.accounts.getSettings()
    return syncManager.searchMessages(query, settings.conversationView)
  })
  ipcMain.handle(IPC_CHANNELS.MAIL_CONTACTS, (_e, prefix: string, accountId?: string) =>
    db.messages.suggestContacts(prefix, accountId)
  )

  // Labels
  ipcMain.handle(IPC_CHANNELS.LABELS_LIST, (_e, accountId?: string) =>
    db.folders.listLabels(accountId)
  )
  ipcMain.handle(IPC_CHANNELS.LABELS_CREATE, (_e, input: LabelCreateInput) =>
    db.folders.createLabel(input)
  )
  ipcMain.handle(IPC_CHANNELS.LABELS_DELETE, (_e, labelId: string) =>
    db.folders.deleteLabel(labelId)
  )
  ipcMain.handle(
    IPC_CHANNELS.LABELS_ASSIGN,
    (_e, messageIds: string[], labelId: string, assign: boolean) =>
      db.messages.assignLabel(messageIds, labelId, assign)
  )

  // Compose & Attachments
  ipcMain.handle(IPC_CHANNELS.COMPOSE_SAVE_DRAFT, (_e, draft: ComposePayload) =>
    syncManager.saveDraft(draft)
  )
  ipcMain.handle(IPC_CHANNELS.COMPOSE_SEND, (_e, payload: ComposePayload) =>
    syncManager.sendMail(payload)
  )
  ipcMain.handle(IPC_CHANNELS.COMPOSE_PICK_FILES, async (): Promise<PickedAttachmentFile[]> => {
    const win = getMainWindow()
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '첨부파일 선택',
      properties: ['openFile', 'multiSelections']
    })
    if (res.canceled) return []
    const files: PickedAttachmentFile[] = []
    for (const filePath of res.filePaths) {
      try {
        const stat = fs.statSync(filePath)
        const filename = path.basename(filePath)
        files.push({
          filename,
          path: filePath,
          contentType: guessMimeType(filename),
          sizeBytes: stat.size
        })
      } catch {
        // skip unreadable file
      }
    }
    return files
  })

  ipcMain.handle(IPC_CHANNELS.ATTACH_DOWNLOAD, (_e, attachmentId: string) =>
    syncManager.ensureAttachmentOnDisk(attachmentId)
  )

  ipcMain.handle(
    IPC_CHANNELS.ATTACH_PREVIEW_DATA,
    async (_e, attachmentId: string): Promise<AttachmentPreviewData> => {
      const localPath = await syncManager.ensureAttachmentOnDisk(attachmentId)
      const att = db.messages.getAttachmentById(attachmentId)!
      const buf = fs.readFileSync(localPath)
      const dataUrl = `data:${att.contentType};base64,${buf.toString('base64')}`
      return {
        attachmentId: att.id,
        filename: att.filename,
        contentType: att.contentType,
        dataUrl,
        sizeBytes: buf.length
      }
    }
  )

  ipcMain.handle(IPC_CHANNELS.ATTACH_SAVE_DIALOG, async (_e, attachmentId: string) => {
    const localPath = await syncManager.ensureAttachmentOnDisk(attachmentId)
    const att = db.messages.getAttachmentById(attachmentId)!
    const win = getMainWindow()
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: '첨부파일 저장',
      defaultPath: att.filename
    })
    if (res.canceled || !res.filePath) return false
    fs.copyFileSync(localPath, res.filePath)
    return true
  })

  ipcMain.handle(IPC_CHANNELS.ATTACH_SAVE_ALL_DIALOG, async (_e, messageId: string) => {
    const attachments = db.messages.listAttachmentsForMessage(messageId).filter((a) => !a.isInline)
    if (attachments.length === 0) return 0
    const win = getMainWindow()
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '모든 첨부파일을 저장할 폴더 선택',
      properties: ['openDirectory', 'createDirectory']
    })
    if (res.canceled || res.filePaths.length === 0) return 0
    const targetDir = res.filePaths[0]
    let saved = 0
    for (const att of attachments) {
      try {
        const srcPath = await syncManager.ensureAttachmentOnDisk(att.id)
        fs.copyFileSync(srcPath, path.join(targetDir, att.filename))
        saved++
      } catch {
        // continue saving remaining files
      }
    }
    return saved
  })

  // Settings & System
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => db.accounts.getSettings())
  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (_e, patch: Partial<AppSettings>) =>
    db.accounts.updateSettings(patch)
  )

  ipcMain.handle(IPC_CHANNELS.WINDOW_SET_TITLEBAR_THEME, (_e, isDark: boolean) => {
    const win = getMainWindow()
    if (!win || process.platform !== 'win32') return
    try {
      win.setTitleBarOverlay({
        color: isDark ? '#1F1F1F' : '#F5F5F5',
        symbolColor: isDark ? '#FFFFFF' : '#242424',
        height: 44
      })
    } catch {
      // ignore on platforms without titleBarOverlay
    }
  })

  ipcMain.handle(IPC_CHANNELS.SYSTEM_OPEN_EXTERNAL, async (_e, url: string) => {
    if (!isSafeExternalUrl(url)) return false
    await shell.openExternal(url)
    return true
  })
}
