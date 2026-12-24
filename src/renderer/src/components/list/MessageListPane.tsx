import React, { useMemo, useRef } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  Button,
  Checkbox,
  Menu,
  MenuItemRadio,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Spinner
} from '@fluentui/react-components'
import {
  ArrowSort20Regular,
  CloudArrowDown16Regular,
  Dismiss16Regular,
  MailInbox24Regular
} from '@fluentui/react-icons'
import type { FilterChip, SortField, ThreadSummary } from '@shared/types'
import { useUiStore } from '../../store/uiStore'
import { useFoldersQuery, useLabelsQuery, useMailMutations } from '../../hooks/useMailQueries'
import { getDateSectionLabel } from '../../utils/formatters'
import { MessageListItem } from './MessageListItem'

interface MessageListPaneProps {
  threads: ThreadSummary[]
  isLoading: boolean
}

type VirtualRow =
  | { kind: 'header'; key: string; label: string }
  | { kind: 'thread'; key: string; thread: ThreadSummary }

const FILTER_CHIPS: Array<{ id: FilterChip; label: string }> = [
  { id: 'all', label: '전체' },
  { id: 'unread', label: '안 읽음' },
  { id: 'flagged', label: '플래그' },
  { id: 'attachments', label: '첨부' }
]

const SORT_LABELS: Record<SortField, string> = {
  date_desc: '최신순',
  date_asc: '오래된순',
  from_asc: '보낸사람순',
  size_desc: '크기순'
}

export const MessageListPane: React.FC<MessageListPaneProps> = ({ threads, isLoading }) => {
  const activeView = useUiStore((s) => s.activeView)
  const selectedThread = useUiStore((s) => s.selectedThread)
  const setSelectedThread = useUiStore((s) => s.setSelectedThread)
  const checkedMessageIds = useUiStore((s) => s.checkedMessageIds)
  const toggleCheckedMessages = useUiStore((s) => s.toggleCheckedMessages)
  const setCheckedMessages = useUiStore((s) => s.setCheckedMessages)
  const clearCheckedMessages = useUiStore((s) => s.clearCheckedMessages)
  const filterChip = useUiStore((s) => s.filterChip)
  const setFilterChip = useUiStore((s) => s.setFilterChip)
  const sortField = useUiStore((s) => s.sortField)
  const setSortField = useUiStore((s) => s.setSortField)
  const density = useUiStore((s) => s.settings.density)
  const activeSearchQuery = useUiStore((s) => s.activeSearchQuery)
  const submitSearch = useUiStore((s) => s.submitSearch)
  const clearSearch = useUiStore((s) => s.clearSearch)

  const { data: folders = [] } = useFoldersQuery()
  const { data: labels = [] } = useLabelsQuery()
  const mutations = useMailMutations()

  const scrollParentRef = useRef<HTMLDivElement | null>(null)

  const viewTitle = useMemo(() => {
    if (activeView.type === 'all_inboxes') return '통합 받은편지함'
    if (activeView.type === 'search') return `검색 결과`
    if (activeView.type === 'folder') {
      return folders.find((f) => f.id === activeView.folderId)?.name ?? '폴더'
    }
    if (activeView.type === 'label') {
      const lbl = labels.find((l) => l.id === activeView.labelId)
      return lbl ? `라벨: ${lbl.name}` : '라벨'
    }
    return '메일'
  }, [activeView, folders, labels])

  // Build flat virtual list with Date Section Headers when sorted by date
  const virtualRows = useMemo<VirtualRow[]>(() => {
    const out: VirtualRow[] = []
    const useDateGroups = sortField === 'date_desc' || sortField === 'date_asc'
    let lastSection = ''

    for (const thread of threads) {
      if (useDateGroups) {
        const section = getDateSectionLabel(thread.latestDateTs)
        if (section !== lastSection) {
          out.push({ kind: 'header', key: `hdr_${section}`, label: section })
          lastSection = section
        }
      }
      out.push({ kind: 'thread', key: `${thread.accountId}::${thread.threadId}`, thread })
    }
    return out
  }, [threads, sortField])

  const rowHeight = density === 'compact' ? 48 : density === 'roomy' ? 102 : 78

  const virtualizer = useVirtualizer({
    count: virtualRows.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: (index) => (virtualRows[index]?.kind === 'header' ? 28 : rowHeight),
    overscan: 10
  })

  const allMessageIds = useMemo(() => threads.flatMap((t) => t.messageIds), [threads])
  const allChecked =
    allMessageIds.length > 0 && allMessageIds.every((id) => checkedMessageIds.includes(id))

  const handleSelectThread = (thread: ThreadSummary) => {
    setSelectedThread({ threadId: thread.threadId, accountId: thread.accountId })
    if (thread.unreadCount > 0) {
      mutations.markRead.mutate({ ids: thread.messageIds, isRead: true })
    }
  }

  return (
    <section
      className="flex flex-col h-full"
      style={{ backgroundColor: 'var(--bg-surface)' }}
      aria-label="메일 목록"
    >
      {/* Header */}
      <div
        className="px-3 pt-2.5 pb-2 border-b shrink-0 flex flex-col gap-2"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Checkbox
              checked={allChecked ? true : checkedMessageIds.length > 0 ? 'mixed' : false}
              onChange={() => {
                if (allChecked || checkedMessageIds.length > 0) {
                  clearCheckedMessages()
                } else {
                  setCheckedMessages(allMessageIds)
                }
              }}
              aria-label="전체 선택"
            />
            <h2
              className="text-[15px] font-semibold truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {viewTitle}
            </h2>
            <span className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              ({threads.length})
            </span>
          </div>

          <Menu
            checkedValues={{ sort: [sortField] }}
            onCheckedValueChange={(_e, data) => {
              const next = data.checkedItems[0] as SortField | undefined
              if (next) setSortField(next)
            }}
          >
            <MenuTrigger disableButtonEnhancement>
              <Button appearance="subtle" size="small" icon={<ArrowSort20Regular />}>
                {SORT_LABELS[sortField]}
              </Button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                <MenuItemRadio name="sort" value="date_desc">최신순</MenuItemRadio>
                <MenuItemRadio name="sort" value="date_asc">오래된순</MenuItemRadio>
                <MenuItemRadio name="sort" value="from_asc">보낸사람순</MenuItemRadio>
                <MenuItemRadio name="sort" value="size_desc">크기순</MenuItemRadio>
              </MenuList>
            </MenuPopover>
          </Menu>
        </div>

        {/* Filter Chips */}
        {activeView.type !== 'search' ? (
          <div className="flex items-center gap-1.5">
            {FILTER_CHIPS.map((chip) => {
              const active = filterChip === chip.id
              return (
                <button
                  key={chip.id}
                  type="button"
                  data-testid={`filter-chip-${chip.id}`}
                  onClick={() => setFilterChip(chip.id)}
                  className="px-2.5 py-0.5 rounded-full text-[12px] font-medium cursor-pointer transition-colors border"
                  style={{
                    backgroundColor: active ? 'var(--brand-subtle)' : 'transparent',
                    color: active ? 'var(--brand-primary)' : 'var(--text-secondary)',
                    borderColor: active ? 'var(--brand-primary)' : 'var(--border-subtle)'
                  }}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>
        ) : (
          <div
            className="flex items-center justify-between gap-2 px-2 py-1 rounded text-[12px]"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
              질의: <strong style={{ color: 'var(--text-primary)' }}>{activeSearchQuery?.raw}</strong>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {activeSearchQuery && !activeSearchQuery.includeRemote && (
                <Button
                  size="small"
                  appearance="subtle"
                  icon={<CloudArrowDown16Regular />}
                  onClick={() => submitSearch({ ...activeSearchQuery, includeRemote: true })}
                >
                  서버 검색
                </Button>
              )}
              <Button size="small" appearance="subtle" icon={<Dismiss16Regular />} onClick={clearSearch} />
            </div>
          </div>
        )}
      </div>

      {/* Virtualized Message List */}
      <div ref={scrollParentRef} className="flex-1 overflow-y-auto relative">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-full gap-2">
            <Spinner size="medium" />
            <span className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              메일 불러오는 중...
            </span>
          </div>
        ) : virtualRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 px-6 text-center">
            <MailInbox24Regular style={{ color: 'var(--text-muted)', width: 40, height: 40 }} />
            <div className="text-[14px] font-medium" style={{ color: 'var(--text-primary)' }}>
              표시할 메일이 없습니다
            </div>
            <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              {activeView.type === 'search'
                ? '다른 검색어나 필터 조건으로 다시 시도해 보세요.'
                : '이 폴더가 비어 있거나 선택한 필터에 해당하는 메일이 없습니다.'}
            </div>
          </div>
        ) : (
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative'
            }}
          >
            {virtualizer.getVirtualItems().map((vItem) => {
              const row = virtualRows[vItem.index]
              if (!row) return null

              if (row.kind === 'header') {
                return (
                  <div
                    key={row.key}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${vItem.size}px`,
                      transform: `translateY(${vItem.start}px)`,
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)'
                    }}
                    className="px-3 flex items-center text-[11px] font-semibold border-b"
                  >
                    {row.label}
                  </div>
                )
              }

              const t = row.thread
              const isSelected =
                selectedThread?.threadId === t.threadId &&
                selectedThread?.accountId === t.accountId
              const isChecked = t.messageIds.every((id) => checkedMessageIds.includes(id))
              const archiveFolder = folders.find(
                (f) => f.accountId === t.accountId && f.specialUse === 'archive'
              )

              return (
                <div
                  key={row.key}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: `${vItem.size}px`,
                    transform: `translateY(${vItem.start}px)`
                  }}
                >
                  <MessageListItem
                    thread={t}
                    density={density}
                    isSelected={isSelected}
                    isChecked={isChecked}
                    multiSelectActive={checkedMessageIds.length > 0}
                    onSelect={() => handleSelectThread(t)}
                    onToggleCheck={() => toggleCheckedMessages(t.messageIds)}
                    onQuickRead={() =>
                      mutations.markRead.mutate({ ids: t.messageIds, isRead: t.unreadCount > 0 })
                    }
                    onQuickFlag={() =>
                      mutations.toggleFlag.mutate({ ids: t.messageIds, isFlagged: !t.isFlagged })
                    }
                    onQuickArchive={() => {
                      if (archiveFolder) {
                        mutations.moveMessages.mutate({
                          ids: t.messageIds,
                          targetFolderId: archiveFolder.id
                        })
                      }
                    }}
                    onQuickDelete={() => {
                      mutations.deleteMessages.mutate({ ids: t.messageIds })
                      if (isSelected) setSelectedThread(null)
                    }}
                  />
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
