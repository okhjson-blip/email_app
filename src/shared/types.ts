export type AccountProviderPreset = 'gmail' | 'naver' | 'daum' | 'outlook' | 'custom' | 'demo'

export type FolderSpecialUse =
  | 'inbox'
  | 'sent'
  | 'drafts'
  | 'trash'
  | 'junk'
  | 'archive'
  | 'custom'

export type ThemeMode = 'light' | 'dark' | 'system'
export type DensityMode = 'compact' | 'cozy' | 'roomy'
export type SortField = 'date_desc' | 'date_asc' | 'from_asc' | 'size_desc'
export type FilterChip = 'all' | 'unread' | 'flagged' | 'attachments'

export interface EmailAddress {
  name: string
  address: string
}

export interface ProviderPreset {
  id: AccountProviderPreset
  name: string
  description: string
  imapHost: string
  imapPort: number
  imapSecure: boolean
  smtpHost: string
  smtpPort: number
  smtpSecure: boolean
  guideTitle: string
  guideSteps: string[]
  guideUrl?: string
  autoSavesSent?: boolean
}

export interface AccountPublic {
  id: string
  email: string
  displayName: string
  providerPreset: AccountProviderPreset
  imapHost: string
  imapPort: number
  imapSecure: boolean
  smtpHost: string
  smtpPort: number
  smtpSecure: boolean
  signatureHtml: string
  isDemo: boolean
  createdAt: string
}

export interface AccountConnectionInput {
  email: string
  password: string
  providerPreset: AccountProviderPreset
  imapHost: string
  imapPort: number
  imapSecure: boolean
  smtpHost: string
  smtpPort: number
  smtpSecure: boolean
}

export interface AccountCreateInput extends AccountConnectionInput {
  displayName: string
  signatureHtml?: string
}

export interface AccountUpdateInput {
  id: string
  displayName?: string
  signatureHtml?: string
  password?: string
  imapHost?: string
  imapPort?: number
  imapSecure?: boolean
  smtpHost?: string
  smtpPort?: number
  smtpSecure?: boolean
}

export interface ConnectionTestResult {
  ok: boolean
  imapOk: boolean
  smtpOk: boolean
  error?: string
  details?: string
}

export interface Folder {
  id: string
  accountId: string
  remotePath: string
  name: string
  specialUse: FolderSpecialUse
  delimiter: string
  parentPath: string | null
  uidValidity: number
  lastSyncedUid: number
  unreadCount: number
  totalCount: number
  isFavorite: boolean
}

export interface Label {
  id: string
  accountId: string
  name: string
  colorHex: string
}

export interface LabelCreateInput {
  accountId: string
  name: string
  colorHex: string
}

export interface AttachmentMeta {
  id: string
  messageId: string
  filename: string
  contentType: string
  sizeBytes: number
  contentId: string | null
  isInline: boolean
  localPath: string | null
}

export interface MessageSummary {
  id: string
  accountId: string
  folderId: string
  uid: number
  messageIdHeader: string | null
  inReplyTo: string | null
  threadId: string
  subject: string
  fromName: string
  fromAddress: string
  to: EmailAddress[]
  cc: EmailAddress[]
  snippet: string
  dateTs: number
  isRead: boolean
  isFlagged: boolean
  isDraft: boolean
  hasAttachments: boolean
  sizeBytes: number
  labels: Label[]
}

export interface AttachmentPreviewChip {
  id: string
  filename: string
  contentType: string
  sizeBytes: number
}

export interface ThreadSummary {
  threadId: string
  accountId: string
  folderId: string
  subject: string
  participants: EmailAddress[]
  latestMessageId: string
  latestDateTs: number
  snippet: string
  messageCount: number
  unreadCount: number
  isFlagged: boolean
  hasAttachments: boolean
  sizeBytes: number
  labels: Label[]
  messageIds: string[]
  attachmentsPreview: AttachmentPreviewChip[]
}

export interface MessageDetail extends MessageSummary {
  bcc: EmailAddress[]
  references: string[]
  textBody: string
  htmlBody: string | null
  bodyDownloaded: boolean
  attachments: AttachmentMeta[]
  inlineCidMap: Record<string, string>
}

export interface ListThreadsParams {
  accountId?: string
  folderId?: string
  specialUse?: FolderSpecialUse
  labelId?: string
  filter?: FilterChip
  sort?: SortField
  conversationView?: boolean
  limit?: number
  offset?: number
}

export interface ComposeAttachmentInput {
  id?: string
  filename: string
  path?: string
  contentBase64?: string
  contentType: string
  sizeBytes: number
}

export interface ComposePayload {
  draftId?: string
  accountId: string
  to: EmailAddress[]
  cc: EmailAddress[]
  bcc: EmailAddress[]
  subject: string
  htmlBody: string
  textBody: string
  inReplyTo?: string
  references?: string[]
  attachments: ComposeAttachmentInput[]
}

export interface SendMailResult {
  ok: boolean
  messageId?: string
  queuedOffline?: boolean
  error?: string
}

export interface SearchQuery {
  raw: string
  accountId?: string
  folderId?: string
  from?: string
  to?: string
  subject?: string
  hasAttachment?: boolean
  isUnread?: boolean
  isFlagged?: boolean
  label?: string
  afterTs?: number
  beforeTs?: number
  text?: string
  includeRemote?: boolean
}

export interface AppSettings {
  theme: ThemeMode
  density: DensityMode
  conversationView: boolean
  undoSendSeconds: 0 | 5 | 7 | 10
  blockExternalImages: boolean
  trustedSenders: string[]
}

export interface SyncStatusEvent {
  accountId: string
  status: 'idle' | 'syncing' | 'error' | 'offline'
  message?: string
  lastSyncedAt?: number
  folderId?: string
}

export interface NewMailEvent {
  accountId: string
  folderId: string
  count: number
  latestSubject: string
  latestFrom: string
}

export interface ContactSuggestion {
  name: string
  address: string
  frequency: number
}
