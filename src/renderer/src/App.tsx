import React, { useEffect, useState } from 'react'
import { FluentProvider } from '@fluentui/react-components'
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import { fluentMailDarkTheme, fluentMailLightTheme } from './theme/fluentTheme'
import { useUiStore } from './store/uiStore'
import { useSyncEventBridge, useThreadListQuery } from './hooks/useMailQueries'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'
import { TitleBar } from './components/layout/TitleBar'
import { CommandBar } from './components/layout/CommandBar'
import { FolderSidebar } from './components/sidebar/FolderSidebar'
import { MessageListPane } from './components/list/MessageListPane'
import { ReadingPane } from './components/reading/ReadingPane'
import { AttachmentPreviewModal } from './components/reading/AttachmentPreviewModal'
import { AccountWizardModal } from './components/onboarding/AccountWizardModal'
import { SettingsModal } from './components/onboarding/SettingsModal'
import { CommandPalette } from './components/modals/CommandPalette'
import { ShortcutsModal } from './components/modals/ShortcutsModal'
import { ToastOverlay } from './components/layout/ToastOverlay'

export const App: React.FC = () => {
  const settings = useUiStore((s) => s.settings)
  const hydrateSettings = useUiStore((s) => s.hydrateSettings)
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed)

  const [systemPrefersDark, setSystemPrefersDark] = useState(
    () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  )

  useSyncEventBridge()
  const { data: threads = [], isLoading: threadsLoading } = useThreadListQuery()
  useKeyboardShortcuts(threads)

  // Load persisted settings from SQLite on startup
  useEffect(() => {
    void window.mailApi.getSettings().then(hydrateSettings)
  }, [hydrateSettings])

  // Watch OS dark-mode changes
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const resolvedDark =
    settings.theme === 'dark' || (settings.theme === 'system' && systemPrefersDark)

  // Sync HTML data attributes & Windows native titleBarOverlay color
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedDark ? 'dark' : 'light')
    document.documentElement.setAttribute('data-density', settings.density)
    void window.mailApi.setTitleBarTheme(resolvedDark)
  }, [resolvedDark, settings.density])

  return (
    <FluentProvider
      theme={resolvedDark ? fluentMailDarkTheme : fluentMailLightTheme}
      style={{ height: '100%', width: '100%' }}
    >
      <div
        className="flex flex-col h-full w-full overflow-hidden"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      >
        <TitleBar resolvedDark={resolvedDark} />
        <CommandBar threads={threads} />

        {/* 3-Pane Resizable Outlook Workspace */}
        <div className="flex-1 min-h-0 overflow-hidden">
          <PanelGroup direction="horizontal" autoSaveId="fluentmail-3pane-v1">
            {!sidebarCollapsed && (
              <>
                <Panel defaultSize={18} minSize={13} maxSize={28} order={1}>
                  <FolderSidebar />
                </Panel>
                <PanelResizeHandle className="pane-resize-handle" />
              </>
            )}

            <Panel defaultSize={28} minSize={20} maxSize={45} order={2}>
              <MessageListPane threads={threads} isLoading={threadsLoading} />
            </Panel>

            <PanelResizeHandle className="pane-resize-handle" />

            <Panel defaultSize={54} minSize={35} order={3}>
              <ReadingPane resolvedDark={resolvedDark} />
            </Panel>
          </PanelGroup>
        </div>

        {/* Modals & Overlays */}
        <AccountWizardModal />
        <SettingsModal />
        <AttachmentPreviewModal />
        <CommandPalette />
        <ShortcutsModal />
        <ToastOverlay />
      </div>
    </FluentProvider>
  )
}

export default App
