import type {
  AccountConnectionInput,
  AccountCreateInput,
  AccountPublic,
  AccountUpdateInput,
  AppSettings,
  ComposePayload,
  ConnectionTestResult,
  ContactSuggestion,
  Folder,
  Label,
  LabelCreateInput,
  ListThreadsParams,
  MessageDetail,
  NewMailEvent,
  ProviderPreset,
  SearchQuery,
  SendMailResult,
  SyncStatusEvent,
  ThreadSummary
} from './types'

export const IPC_CHANNELS = {
  // Accounts & Providers
  ACCOUNTS_PRESETS: 'accounts:presets',
  ACCOUNTS_LIST: 'accounts:list',
  ACCOUNTS_TEST: 'accounts:test',
  ACCOUNTS_SAVE: 'accounts:save',
  ACCOUNTS_UPDATE: 'accounts:update',
  ACCOUNTS_DELETE: 'accounts:delete',
  ACCOUNTS_ENABLE_DEMO: 'accounts:enableDemo',

  // Folders & Sync
  FOLDERS_LIST: 'folders:list',
  FOLDERS_TOGGLE_FAVORITE: 'folders:toggleFavorite',
  SYNC_ACCOUNT: 'sync:account',
  SYNC_FOLDER: 'sync:folder',
  SYNC_GET_STATUS: 'sync:getStatus',

  // Messages & Threads
  MAIL_LIST_THREADS: 'mail:listThreads',
  MAIL_GET_THREAD: 'mail:getThread',
  MAIL_MARK_READ: 'mail:markRead',
  MAIL_TOGGLE_FLAG: 'mail:toggleFlag',
  MAIL_MOVE: 'mail:move',
  MAIL_DELETE: 'mail:delete',
  MAIL_SEARCH: 'mail:search',
  MAIL_CONTACTS: 'mail:contacts',

  // Labels
  LABELS_LIST: 'labels:list',
  LABELS_CREATE: 'labels:create',
  LABELS_DELETE: 'labels:delete',
  LABELS_ASSIGN: 'labels:assign',

  // Compose & Attachments
  COMPOSE_SAVE_DRAFT: 'compose:saveDraft',
  COMPOSE_SEND: 'compose:send',
  COMPOSE_PICK_FILES: 'compose:pickFiles',
  ATTACH_DOWNLOAD: 'attachments:download',
  ATTACH_PREVIEW_DATA: 'attachments:previewData',
  ATTACH_SAVE_DIALOG: 'attachments:saveDialog',
  ATTACH_SAVE_ALL_DIALOG: 'attachments:saveAllDialog',

  // Settings & Window
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  WINDOW_SET_TITLEBAR_THEME: 'window:setTitleBarTheme',
  SYSTEM_OPEN_EXTERNAL: 'system:openExternal',

  // Push events (Main -> Renderer)
  EVENT_SYNC_STATUS: 'event:syncStatus',
  EVENT_NEW_MAIL: 'event:newMail'
} as const

export interface PickedAttachmentFile {
  filename: string
  path: string
  contentType: string
  sizeBytes: number
}

export interface AttachmentPreviewData {
  attachmentId: string
  filename: string
  contentType: string
  dataUrl: string
  sizeBytes: number
}

export interface MailApi {
  // Accounts
  getProviderPresets(): Promise<ProviderPreset[]>
  listAccounts(): Promise<AccountPublic[]>
  testConnection(input: AccountConnectionInput): Promise<ConnectionTestResult>
  saveAccount(input: AccountCreateInput): Promise<AccountPublic>
  updateAccount(input: AccountUpdateInput): Promise<AccountPublic>
  deleteAccount(accountId: string): Promise<void>
  enableDemoAccount(): Promise<AccountPublic>

  // Folders & Sync
  listFolders(accountId?: string): Promise<Folder[]>
  toggleFolderFavorite(folderId: string, isFavorite: boolean): Promise<void>
  syncAccount(accountId: string): Promise<void>
  syncFolder(folderId: string): Promise<void>
  getSyncStatuses(): Promise<Record<string, SyncStatusEvent>>

  // Messages & Threads
  listThreads(params: ListThreadsParams): Promise<ThreadSummary[]>
  getThreadMessages(threadId: string, accountId: string): Promise<MessageDetail[]>
  markRead(messageIds: string[], isRead: boolean): Promise<void>
  toggleFlag(messageIds: string[], isFlagged: boolean): Promise<void>
  moveMessages(messageIds: string[], targetFolderId: string): Promise<void>
  deleteMessages(messageIds: string[], permanent?: boolean): Promise<void>
  searchMessages(query: SearchQuery): Promise<ThreadSummary[]>
  suggestContacts(prefix: string, accountId?: string): Promise<ContactSuggestion[]>

  // Labels
  listLabels(accountId?: string): Promise<Label[]>
  createLabel(input: LabelCreateInput): Promise<Label>
  deleteLabel(labelId: string): Promise<void>
  assignLabel(messageIds: string[], labelId: string, assign: boolean): Promise<void>

  // Compose & Attachments
  saveDraft(draft: ComposePayload): Promise<string>
  sendMail(payload: ComposePayload): Promise<SendMailResult>
  pickAttachmentFiles(): Promise<PickedAttachmentFile[]>
  downloadAttachment(attachmentId: string): Promise<string>
  getAttachmentPreviewData(attachmentId: string): Promise<AttachmentPreviewData>
  saveAttachmentDialog(attachmentId: string): Promise<boolean>
  saveAllAttachmentsDialog(messageId: string): Promise<number>

  // Settings & System
  getSettings(): Promise<AppSettings>
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>
  setTitleBarTheme(isDark: boolean): Promise<void>
  openExternalUrl(url: string): Promise<boolean>

  // Push events
  onSyncStatus(cb: (event: SyncStatusEvent) => void): () => void
  onNewMail(cb: (event: NewMailEvent) => void): () => void
}
