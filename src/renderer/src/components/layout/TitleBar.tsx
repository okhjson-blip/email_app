import React from 'react'
import {
  Button,
  Menu,
  MenuItemRadio,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Spinner,
  Tooltip
} from '@fluentui/react-components'
import {
  ArrowSync16Regular,
  Keyboard16Regular,
  Mail20Filled,
  Navigation20Regular,
  Settings20Regular,
  TextDensity20Regular,
  WeatherMoon20Regular,
  WeatherSunny20Regular
} from '@fluentui/react-icons'
import type { DensityMode } from '@shared/types'
import { useUiStore } from '../../store/uiStore'
import { useAccountsQuery } from '../../hooks/useMailQueries'
import { SearchBar } from '../search/SearchBar'

interface TitleBarProps {
  resolvedDark: boolean
}

const DENSITY_LABELS: Record<DensityMode, string> = {
  compact: '컴팩트 (좁게)',
  cozy: '기본 (균형)',
  roomy: '편안함 (넓게)'
}

export const TitleBar: React.FC<TitleBarProps> = ({ resolvedDark }) => {
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const settings = useUiStore((s) => s.settings)
  const setTheme = useUiStore((s) => s.setTheme)
  const setDensity = useUiStore((s) => s.setDensity)
  const setShowSettings = useUiStore((s) => s.setShowSettings)
  const setShowShortcutsModal = useUiStore((s) => s.setShowShortcutsModal)
  const syncStatuses = useUiStore((s) => s.syncStatuses)
  const pushToast = useUiStore((s) => s.pushToast)

  const { data: accounts = [] } = useAccountsQuery()

  const isAnySyncing = Object.values(syncStatuses).some((s) => s.status === 'syncing')

  const handleManualSync = async () => {
    if (accounts.length === 0) return
    for (const acc of accounts) {
      void window.mailApi.syncAccount(acc.id)
    }
    pushToast('info', '모든 계정의 동기화를 시작했습니다.')
  }

  return (
    <header
      className="titlebar-drag flex items-center justify-between h-[44px] px-3 border-b shrink-0 select-none"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-subtle)',
        // Reserve space for Windows native minimize/maximize/close titleBarOverlay
        paddingRight: 146
      }}
    >
      {/* Left: Sidebar toggle + App brand */}
      <div className="titlebar-no-drag flex items-center gap-2 shrink-0">
        <Tooltip content="폴더 창 접기/펼치기" relationship="label">
          <Button
            appearance="subtle"
            size="small"
            icon={<Navigation20Regular />}
            onClick={toggleSidebar}
            aria-label="사이드바 전환"
          />
        </Tooltip>
        <div className="flex items-center gap-2">
          <div
            className="w-6 h-6 rounded-md flex items-center justify-center text-white shadow-xs"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Mail20Filled className="w-4 h-4" />
          </div>
          <span className="text-[14px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            FluentMail
          </span>
        </div>
      </div>

      {/* Center: Global Search Bar */}
      <div className="flex-1 flex justify-center px-4 min-w-[240px]">
        <SearchBar />
      </div>

      {/* Right: Sync, Density, Theme, Shortcuts, Settings */}
      <div className="titlebar-no-drag flex items-center gap-1 shrink-0">
        <Tooltip content={isAnySyncing ? '동기화 중...' : '지금 동기화'} relationship="label">
          <Button
            appearance="subtle"
            size="small"
            onClick={() => void handleManualSync()}
            icon={isAnySyncing ? <Spinner size="extra-tiny" /> : <ArrowSync16Regular />}
            aria-label="동기화"
          />
        </Tooltip>

        <Menu
          checkedValues={{ density: [settings.density] }}
          onCheckedValueChange={(_e, data) => {
            const next = data.checkedItems[0] as DensityMode | undefined
            if (next) setDensity(next)
          }}
        >
          <MenuTrigger disableButtonEnhancement>
            <Tooltip content={`표시 밀도: ${DENSITY_LABELS[settings.density]}`} relationship="label">
              <Button
                data-testid="density-menu-btn"
                appearance="subtle"
                size="small"
                icon={<TextDensity20Regular />}
                aria-label="표시 밀도"
              />
            </Tooltip>
          </MenuTrigger>
          <MenuPopover>
            <MenuList>
              <MenuItemRadio name="density" value="compact" data-testid="density-compact">
                컴팩트 (좁게 · 48px)
              </MenuItemRadio>
              <MenuItemRadio name="density" value="cozy" data-testid="density-cozy">
                기본 (균형 · 78px)
              </MenuItemRadio>
              <MenuItemRadio name="density" value="roomy" data-testid="density-roomy">
                편안함 (넓게 · 102px)
              </MenuItemRadio>
            </MenuList>
          </MenuPopover>
        </Menu>

        <Tooltip content={resolvedDark ? '라이트 모드로 전환' : '다크 모드로 전환'} relationship="label">
          <Button
            data-testid="theme-toggle-btn"
            appearance="subtle"
            size="small"
            icon={resolvedDark ? <WeatherSunny20Regular /> : <WeatherMoon20Regular />}
            onClick={() => setTheme(resolvedDark ? 'light' : 'dark')}
            aria-label="테마 전환"
          />
        </Tooltip>

        <Tooltip content="키보드 단축키 (?)" relationship="label">
          <Button
            appearance="subtle"
            size="small"
            icon={<Keyboard16Regular />}
            onClick={() => setShowShortcutsModal(true)}
            aria-label="단축키"
          />
        </Tooltip>

        <Tooltip content="설정" relationship="label">
          <Button
            data-testid="settings-btn"
            appearance="subtle"
            size="small"
            icon={<Settings20Regular />}
            onClick={() => setShowSettings(true)}
            aria-label="설정"
          />
        </Tooltip>
      </div>
    </header>
  )
}
