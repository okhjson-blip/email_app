import React, { useEffect, useMemo, useState } from 'react'
import { Dialog, DialogSurface } from '@fluentui/react-components'
import {
  Add16Regular,
  ArrowSync16Regular,
  Compose16Regular,
  Folder16Regular,
  Keyboard16Regular,
  Search16Regular,
  Settings16Regular,
  TextDensity16Regular,
  WeatherMoon16Regular
} from '@fluentui/react-icons'
import { useUiStore } from '../../store/uiStore'
import { useAccountsQuery, useFoldersQuery } from '../../hooks/useMailQueries'

interface PaletteCommand {
  id: string
  group: string
  label: string
  hint?: string
  icon: React.ReactNode
  run: () => void
}

export const CommandPalette: React.FC = () => {
  const open = useUiStore((s) => s.showCommandPalette)
  const setOpen = useUiStore((s) => s.setShowCommandPalette)
  const openCompose = useUiStore((s) => s.openCompose)
  const setActiveView = useUiStore((s) => s.setActiveView)
  const settings = useUiStore((s) => s.settings)
  const setTheme = useUiStore((s) => s.setTheme)
  const setDensity = useUiStore((s) => s.setDensity)
  const setConversationView = useUiStore((s) => s.setConversationView)
  const setShowAccountWizard = useUiStore((s) => s.setShowAccountWizard)
  const setShowSettings = useUiStore((s) => s.setShowSettings)
  const setShowShortcutsModal = useUiStore((s) => s.setShowShortcutsModal)
  const pushToast = useUiStore((s) => s.pushToast)

  const { data: accounts = [] } = useAccountsQuery()
  const { data: folders = [] } = useFoldersQuery()

  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIdx(0)
    }
  }, [open])

  const commands = useMemo<PaletteCommand[]>(() => {
    const list: PaletteCommand[] = [
      {
        id: 'new-mail',
        group: '작업',
        label: '새 메일 작성',
        hint: 'N',
        icon: <Compose16Regular />,
        run: () => {
          if (accounts[0]) openCompose({ kind: 'new', accountId: accounts[0].id, inline: false })
        }
      },
      {
        id: 'sync-all',
        group: '작업',
        label: '모든 계정 지금 동기화',
        icon: <ArrowSync16Regular />,
        run: () => {
          accounts.forEach((a) => void window.mailApi.syncAccount(a.id))
          pushToast('info', '동기화를 시작했습니다.')
        }
      },
      {
        id: 'toggle-theme',
        group: '화면',
        label: settings.theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환',
        icon: <WeatherMoon16Regular />,
        run: () => setTheme(settings.theme === 'dark' ? 'light' : 'dark')
      },
      {
        id: 'density-compact',
        group: '화면',
        label: '표시 밀도: 컴팩트 (좁게)',
        icon: <TextDensity16Regular />,
        run: () => setDensity('compact')
      },
      {
        id: 'density-cozy',
        group: '화면',
        label: '표시 밀도: 기본 (균형)',
        icon: <TextDensity16Regular />,
        run: () => setDensity('cozy')
      },
      {
        id: 'density-roomy',
        group: '화면',
        label: '표시 밀도: 편안함 (넓게)',
        icon: <TextDensity16Regular />,
        run: () => setDensity('roomy')
      },
      {
        id: 'toggle-conv',
        group: '화면',
        label: settings.conversationView ? '스레드 묶어보기 끄기' : '스레드 묶어보기 켜기',
        icon: <TextDensity16Regular />,
        run: () => setConversationView(!settings.conversationView)
      },
      {
        id: 'add-account',
        group: '계정 및 설정',
        label: '새 이메일 계정 추가 (IMAP/SMTP)',
        icon: <Add16Regular />,
        run: () => setShowAccountWizard(true)
      },
      {
        id: 'open-settings',
        group: '계정 및 설정',
        label: '설정 열기',
        icon: <Settings16Regular />,
        run: () => setShowSettings(true)
      },
      {
        id: 'open-shortcuts',
        group: '계정 및 설정',
        label: '키보드 단축키 보기',
        hint: '?',
        icon: <Keyboard16Regular />,
        run: () => setShowShortcutsModal(true)
      },
      {
        id: 'nav-all-inboxes',
        group: '폴더 이동',
        label: '통합 받은편지함으로 이동',
        hint: 'G I',
        icon: <Folder16Regular />,
        run: () => setActiveView({ type: 'all_inboxes' })
      }
    ]

    for (const f of folders) {
      const acc = accounts.find((a) => a.id === f.accountId)
      list.push({
        id: `folder-${f.id}`,
        group: '폴더 이동',
        label: `${f.name}${acc ? ` (${acc.email})` : ''}`,
        icon: <Folder16Regular />,
        run: () => setActiveView({ type: 'folder', accountId: f.accountId, folderId: f.id })
      })
    }

    return list
  }, [
    accounts,
    folders,
    settings,
    openCompose,
    pushToast,
    setTheme,
    setDensity,
    setConversationView,
    setShowAccountWizard,
    setShowSettings,
    setShowShortcutsModal,
    setActiveView
  ])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands.slice(0, 12)
    return commands
      .filter((c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q))
      .slice(0, 12)
  }, [commands, query])

  const execute = (cmd: PaletteCommand) => {
    setOpen(false)
    cmd.run()
  }

  return (
    <Dialog open={open} onOpenChange={(_e, d) => setOpen(d.open)}>
      <DialogSurface
        data-testid="command-palette"
        style={{
          maxWidth: 540,
          width: '90vw',
          padding: 0,
          overflow: 'hidden'
        }}
      >
        <div
          className="flex items-center gap-2 px-3.5 py-2.5 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search16Regular style={{ color: 'var(--text-secondary)' }} />
          <input
            data-testid="command-palette-input"
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIdx(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIdx((i) =>
                  filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
                )
              } else if (e.key === 'Enter' && filtered[activeIdx]) {
                e.preventDefault()
                execute(filtered[activeIdx])
              } else if (e.key === 'Escape') {
                setOpen(false)
              }
            }}
            placeholder="명령어 또는 폴더 검색..."
            className="flex-1 bg-transparent border-0 outline-none text-[14px] selectable-text"
            style={{ color: 'var(--text-primary)' }}
          />
          <kbd
            className="text-[11px] px-1.5 py-0.5 rounded border"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-6 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              일치하는 명령이 없습니다.
            </div>
          ) : (
            filtered.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                onClick={() => execute(cmd)}
                onMouseEnter={() => setActiveIdx(idx)}
                className="w-full flex items-center justify-between px-3.5 py-2 text-left cursor-pointer text-[13px] transition-colors"
                style={{
                  backgroundColor: idx === activeIdx ? 'var(--bg-selected)' : 'transparent',
                  color: 'var(--text-primary)'
                }}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span style={{ color: 'var(--brand-primary)' }}>{cmd.icon}</span>
                  <span className="truncate">{cmd.label}</span>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {cmd.group}
                  </span>
                </span>
                {cmd.hint && (
                  <kbd
                    className="text-[11px] px-1.5 py-0.5 rounded border shrink-0"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    {cmd.hint}
                  </kbd>
                )}
              </button>
            ))
          )}
        </div>
      </DialogSurface>
    </Dialog>
  )
}
