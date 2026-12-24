import { create } from 'zustand'
import type {
  AppSettings,
  ComposePayload,
  DensityMode,
  FilterChip,
  MessageDetail,
  SearchQuery,
  SortField,
  SyncStatusEvent,
  ThemeMode
} from '@shared/types'

export type ActiveNavView =
  | { type: 'all_inboxes' }
  | { type: 'folder'; accountId: string; folderId: string }
  | { type: 'label'; accountId: string; labelId: string }
  | { type: 'search' }

export interface ComposeSession {
  id: string
  kind: 'new' | 'reply' | 'replyAll' | 'forward' | 'draft'
  accountId: string
  sourceMessage?: MessageDetail
  inline?: boolean
}

export interface PendingSendItem {
  id: string
  payload: ComposePayload
  remainingSec: number
  totalSec: number
  timerId?: number
}

export interface ToastNotice {
  id: string
  kind: 'info' | 'success' | 'error'
  message: string
}

interface UiState {
  // Navigation & Selection
  activeView: ActiveNavView
  selectedThread: { threadId: string; accountId: string } | null
  checkedMessageIds: string[]
  filterChip: FilterChip
  sortField: SortField
  sidebarCollapsed: boolean

  // Search
  searchInput: string
  activeSearchQuery: SearchQuery | null
  recentSearches: string[]

  // Settings (hydrated from SQLite)
  settings: AppSettings

  // Live Sync Status
  syncStatuses: Record<string, SyncStatusEvent>

  // Compose & Modals
  composeSession: ComposeSession | null
  showAccountWizard: boolean
  showSettings: boolean
  showCommandPalette: boolean
  showShortcutsModal: boolean
  previewAttachmentId: string | null

  // Undo Send & Toasts
  pendingSends: PendingSendItem[]
  toasts: ToastNotice[]

  // Actions
  setActiveView(view: ActiveNavView): void
  setSelectedThread(sel: { threadId: string; accountId: string } | null): void
  toggleCheckedMessages(ids: string[]): void
  setCheckedMessages(ids: string[]): void
  clearCheckedMessages(): void
  setFilterChip(chip: FilterChip): void
  setSortField(sort: SortField): void
  toggleSidebar(): void

  setSearchInput(val: string): void
  submitSearch(query: SearchQuery): void
  clearSearch(): void

  hydrateSettings(settings: AppSettings): void
  setTheme(theme: ThemeMode): void
  setDensity(density: DensityMode): void
  setConversationView(enabled: boolean): void
  trustSender(email: string): void

  setSyncStatus(ev: SyncStatusEvent): void
  setSyncStatuses(map: Record<string, SyncStatusEvent>): void

  openCompose(session: Omit<ComposeSession, 'id'>): void
  closeCompose(): void
  setShowAccountWizard(open: boolean): void
  setShowSettings(open: boolean): void
  setShowCommandPalette(open: boolean): void
  setShowShortcutsModal(open: boolean): void
  setPreviewAttachmentId(id: string | null): void

  addPendingSend(item: PendingSendItem): void
  tickPendingSend(id: string): void
  removePendingSend(id: string): void

  pushToast(kind: ToastNotice['kind'], message: string): void
  dismissToast(id: string): void
}

export const useUiStore = create<UiState>((set, get) => ({
  activeView: { type: 'all_inboxes' },
  selectedThread: null,
  checkedMessageIds: [],
  filterChip: 'all',
  sortField: 'date_desc',
  sidebarCollapsed: false,

  searchInput: '',
  activeSearchQuery: null,
  recentSearches: [],

  settings: {
    theme: 'light',
    density: 'cozy',
    conversationView: true,
    undoSendSeconds: 7,
    blockExternalImages: true,
    trustedSenders: []
  },

  syncStatuses: {},

  composeSession: null,
  showAccountWizard: false,
  showSettings: false,
  showCommandPalette: false,
  showShortcutsModal: false,
  previewAttachmentId: null,

  pendingSends: [],
  toasts: [],

  setActiveView: (view) =>
    set({
      activeView: view,
      checkedMessageIds: [],
      selectedThread: null,
      ...(view.type !== 'search' ? { activeSearchQuery: null } : {})
    }),

  setSelectedThread: (sel) => set({ selectedThread: sel }),

  toggleCheckedMessages: (ids) =>
    set((state) => {
      const current = new Set(state.checkedMessageIds)
      const allChecked = ids.every((id) => current.has(id))
      if (allChecked) {
        ids.forEach((id) => current.delete(id))
      } else {
        ids.forEach((id) => current.add(id))
      }
      return { checkedMessageIds: Array.from(current) }
    }),

  setCheckedMessages: (ids) => set({ checkedMessageIds: ids }),
  clearCheckedMessages: () => set({ checkedMessageIds: [] }),
  setFilterChip: (chip) => set({ filterChip: chip }),
  setSortField: (sort) => set({ sortField: sort }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  setSearchInput: (val) => set({ searchInput: val }),
  submitSearch: (query) =>
    set((s) => {
      const nextRecent = query.raw.trim()
        ? [query.raw.trim(), ...s.recentSearches.filter((r) => r !== query.raw.trim())].slice(0, 6)
        : s.recentSearches
      return {
        activeView: { type: 'search' },
        activeSearchQuery: query,
        searchInput: query.raw,
        recentSearches: nextRecent,
        selectedThread: null,
        checkedMessageIds: []
      }
    }),
  clearSearch: () =>
    set({
      searchInput: '',
      activeSearchQuery: null,
      activeView: { type: 'all_inboxes' },
      selectedThread: null
    }),

  hydrateSettings: (settings) => set({ settings }),
  setTheme: (theme) => {
    set((s) => ({ settings: { ...s.settings, theme } }))
    void window.mailApi.updateSettings({ theme })
  },
  setDensity: (density) => {
    set((s) => ({ settings: { ...s.settings, density } }))
    void window.mailApi.updateSettings({ density })
  },
  setConversationView: (conversationView) => {
    set((s) => ({ settings: { ...s.settings, conversationView } }))
    void window.mailApi.updateSettings({ conversationView })
  },
  trustSender: (email) => {
    const clean = email.trim().toLowerCase()
    if (!clean) return
    const existing = get().settings.trustedSenders
    if (existing.includes(clean)) return
    const trustedSenders = [...existing, clean]
    set((s) => ({ settings: { ...s.settings, trustedSenders } }))
    void window.mailApi.updateSettings({ trustedSenders })
  },

  setSyncStatus: (ev) =>
    set((s) => ({ syncStatuses: { ...s.syncStatuses, [ev.accountId]: ev } })),
  setSyncStatuses: (map) => set({ syncStatuses: map }),

  openCompose: (session) =>
    set({
      composeSession: { ...session, id: `cmp_${Date.now()}` }
    }),
  closeCompose: () => set({ composeSession: null }),
  setShowAccountWizard: (open) => set({ showAccountWizard: open }),
  setShowSettings: (open) => set({ showSettings: open }),
  setShowCommandPalette: (open) => set({ showCommandPalette: open }),
  setShowShortcutsModal: (open) => set({ showShortcutsModal: open }),
  setPreviewAttachmentId: (id) => set({ previewAttachmentId: id }),

  addPendingSend: (item) => set((s) => ({ pendingSends: [...s.pendingSends, item] })),
  tickPendingSend: (id) =>
    set((s) => ({
      pendingSends: s.pendingSends.map((p) =>
        p.id === id ? { ...p, remainingSec: Math.max(0, p.remainingSec - 1) } : p
      )
    })),
  removePendingSend: (id) =>
    set((s) => ({ pendingSends: s.pendingSends.filter((p) => p.id !== id) })),

  pushToast: (kind, message) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, message }] }))
    window.setTimeout(() => {
      get().dismissToast(id)
    }, 3600)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}))
