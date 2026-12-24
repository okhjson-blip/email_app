import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS, type MailApi } from '@shared/ipc'
import type { NewMailEvent, SyncStatusEvent } from '@shared/types'

const mailApi: MailApi = {
  // Accounts
  getProviderPresets: () => ipcRenderer.invoke(IPC_CHANNELS.ACCOUNTS_PRESETS),
  listAccounts: () => ipcRenderer.invoke(IPC_CHANNELS.ACCOUNTS_LIST),
  testConnection: (input) => ipcRenderer.invoke(IPC_CHANNELS.ACCOUNTS_TEST, input),
  saveAccount: (input) => ipcRenderer.invoke(IPC_CHANNELS.ACCOUNTS_SAVE, input),
  updateAccount: (input) => ipcRenderer.invoke(IPC_CHANNELS.ACCOUNTS_UPDATE, input),
  deleteAccount: (accountId) => ipcRenderer.invoke(IPC_CHANNELS.ACCOUNTS_DELETE, accountId),
  enableDemoAccount: () => ipcRenderer.invoke(IPC_CHANNELS.ACCOUNTS_ENABLE_DEMO),

  // Folders & Sync
  listFolders: (accountId) => ipcRenderer.invoke(IPC_CHANNELS.FOLDERS_LIST, accountId),
  toggleFolderFavorite: (folderId, isFavorite) =>
    ipcRenderer.invoke(IPC_CHANNELS.FOLDERS_TOGGLE_FAVORITE, folderId, isFavorite),
  syncAccount: (accountId) => ipcRenderer.invoke(IPC_CHANNELS.SYNC_ACCOUNT, accountId),
  syncFolder: (folderId) => ipcRenderer.invoke(IPC_CHANNELS.SYNC_FOLDER, folderId),
  getSyncStatuses: () => ipcRenderer.invoke(IPC_CHANNELS.SYNC_GET_STATUS),

  // Messages & Threads
  listThreads: (params) => ipcRenderer.invoke(IPC_CHANNELS.MAIL_LIST_THREADS, params),
  getThreadMessages: (threadId, accountId) =>
    ipcRenderer.invoke(IPC_CHANNELS.MAIL_GET_THREAD, threadId, accountId),
  markRead: (messageIds, isRead) =>
    ipcRenderer.invoke(IPC_CHANNELS.MAIL_MARK_READ, messageIds, isRead),
  toggleFlag: (messageIds, isFlagged) =>
    ipcRenderer.invoke(IPC_CHANNELS.MAIL_TOGGLE_FLAG, messageIds, isFlagged),
  moveMessages: (messageIds, targetFolderId) =>
    ipcRenderer.invoke(IPC_CHANNELS.MAIL_MOVE, messageIds, targetFolderId),
  deleteMessages: (messageIds, permanent) =>
    ipcRenderer.invoke(IPC_CHANNELS.MAIL_DELETE, messageIds, permanent),
  searchMessages: (query) => ipcRenderer.invoke(IPC_CHANNELS.MAIL_SEARCH, query),
  suggestContacts: (prefix, accountId) =>
    ipcRenderer.invoke(IPC_CHANNELS.MAIL_CONTACTS, prefix, accountId),

  // Labels
  listLabels: (accountId) => ipcRenderer.invoke(IPC_CHANNELS.LABELS_LIST, accountId),
  createLabel: (input) => ipcRenderer.invoke(IPC_CHANNELS.LABELS_CREATE, input),
  deleteLabel: (labelId) => ipcRenderer.invoke(IPC_CHANNELS.LABELS_DELETE, labelId),
  assignLabel: (messageIds, labelId, assign) =>
    ipcRenderer.invoke(IPC_CHANNELS.LABELS_ASSIGN, messageIds, labelId, assign),

  // Compose & Attachments
  saveDraft: (draft) => ipcRenderer.invoke(IPC_CHANNELS.COMPOSE_SAVE_DRAFT, draft),
  sendMail: (payload) => ipcRenderer.invoke(IPC_CHANNELS.COMPOSE_SEND, payload),
  pickAttachmentFiles: () => ipcRenderer.invoke(IPC_CHANNELS.COMPOSE_PICK_FILES),
  downloadAttachment: (attachmentId) =>
    ipcRenderer.invoke(IPC_CHANNELS.ATTACH_DOWNLOAD, attachmentId),
  getAttachmentPreviewData: (attachmentId) =>
    ipcRenderer.invoke(IPC_CHANNELS.ATTACH_PREVIEW_DATA, attachmentId),
  saveAttachmentDialog: (attachmentId) =>
    ipcRenderer.invoke(IPC_CHANNELS.ATTACH_SAVE_DIALOG, attachmentId),
  saveAllAttachmentsDialog: (messageId) =>
    ipcRenderer.invoke(IPC_CHANNELS.ATTACH_SAVE_ALL_DIALOG, messageId),

  // Settings & System
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
  updateSettings: (patch) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch),
  setTitleBarTheme: (isDark) => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_TITLEBAR_THEME, isDark),
  openExternalUrl: (url) => ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_OPEN_EXTERNAL, url),

  // Push Events
  onSyncStatus: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, data: SyncStatusEvent): void => cb(data)
    ipcRenderer.on(IPC_CHANNELS.EVENT_SYNC_STATUS, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.EVENT_SYNC_STATUS, listener)
    }
  },
  onNewMail: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, data: NewMailEvent): void => cb(data)
    ipcRenderer.on(IPC_CHANNELS.EVENT_NEW_MAIL, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.EVENT_NEW_MAIL, listener)
    }
  }
}

contextBridge.exposeInMainWorld('mailApi', mailApi)
