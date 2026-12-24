import React, { useEffect, useRef, useState } from 'react'
import {
  Button,
  Checkbox,
  Input,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  Tooltip
} from '@fluentui/react-components'
import {
  Dismiss16Regular,
  Filter16Regular,
  History16Regular,
  Search16Regular
} from '@fluentui/react-icons'
import { parseSearchString, serializeSearchQuery } from '@shared/searchParser'
import { useUiStore } from '../../store/uiStore'

export const SearchBar: React.FC = () => {
  const searchInput = useUiStore((s) => s.searchInput)
  const setSearchInput = useUiStore((s) => s.setSearchInput)
  const submitSearch = useUiStore((s) => s.submitSearch)
  const clearSearch = useUiStore((s) => s.clearSearch)
  const recentSearches = useUiStore((s) => s.recentSearches)
  const activeView = useUiStore((s) => s.activeView)

  const [filterOpen, setFilterOpen] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [subject, setSubject] = useState('')
  const [label, setLabel] = useState('')
  const [hasAttachment, setHasAttachment] = useState(false)
  const [isUnread, setIsUnread] = useState(false)
  const [isFlagged, setIsFlagged] = useState(false)
  const [afterDate, setAfterDate] = useState('')
  const [beforeDate, setBeforeDate] = useState('')
  const [freeText, setFreeText] = useState('')

  const inputRef = useRef<HTMLInputElement | null>(null)

  // Listen for custom focus-search event from global shortcuts (Ctrl+E or /)
  useEffect(() => {
    const handler = () => {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
    window.addEventListener('fluentmail:focus-search', handler)
    return () => window.removeEventListener('fluentmail:focus-search', handler)
  }, [])

  const syncPopoverFromRaw = (raw: string) => {
    const parsed = parseSearchString(raw)
    setFrom(parsed.from ?? '')
    setTo(parsed.to ?? '')
    setSubject(parsed.subject ?? '')
    setLabel(parsed.label ?? '')
    setHasAttachment(Boolean(parsed.hasAttachment))
    setIsUnread(parsed.isUnread === true)
    setIsFlagged(Boolean(parsed.isFlagged))
    setFreeText(parsed.text ?? '')
    setAfterDate(parsed.afterTs ? new Date(parsed.afterTs).toISOString().slice(0, 10) : '')
    setBeforeDate(parsed.beforeTs ? new Date(parsed.beforeTs).toISOString().slice(0, 10) : '')
  }

  const executeRawSearch = (raw: string, includeRemote = false) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      clearSearch()
      return
    }
    const defaults =
      activeView.type === 'folder'
        ? { accountId: activeView.accountId, folderId: activeView.folderId, includeRemote }
        : { includeRemote }
    const parsed = parseSearchString(trimmed, defaults)
    submitSearch(parsed)
  }

  const applyFilterForm = (e: React.FormEvent) => {
    e.preventDefault()
    const raw = serializeSearchQuery({
      from: from.trim() || undefined,
      to: to.trim() || undefined,
      subject: subject.trim() || undefined,
      label: label.trim() || undefined,
      hasAttachment: hasAttachment || undefined,
      isUnread: isUnread ? true : undefined,
      isFlagged: isFlagged || undefined,
      afterTs: afterDate ? Date.parse(`${afterDate}T00:00:00`) : undefined,
      beforeTs: beforeDate ? Date.parse(`${beforeDate}T23:59:59`) : undefined,
      text: freeText.trim() || undefined
    })
    setSearchInput(raw)
    setFilterOpen(false)
    executeRawSearch(raw)
  }

  return (
    <div className="titlebar-no-drag relative flex items-center w-full max-w-[540px]">
      <div
        className="flex items-center w-full h-[30px] rounded-md px-2.5 gap-1.5 transition-all border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <Search16Regular style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
        <input
          ref={inputRef}
          data-testid="global-search-input"
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              executeRawSearch(searchInput)
            } else if (e.key === 'Escape') {
              clearSearch()
              inputRef.current?.blur()
            }
          }}
          placeholder="메일 검색 (예: from:박지연 has:attachment 견적) — Ctrl+E"
          className="flex-1 bg-transparent border-0 outline-none text-[13px] selectable-text"
          style={{ color: 'var(--text-primary)' }}
        />

        {searchInput && (
          <Tooltip content="검색 지우기" relationship="label">
            <button
              type="button"
              onClick={clearSearch}
              className="p-0.5 rounded hover:opacity-80 cursor-pointer flex items-center"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Dismiss16Regular />
            </button>
          </Tooltip>
        )}

        <Popover
          open={filterOpen}
          onOpenChange={(_e, data) => {
            if (data.open) syncPopoverFromRaw(searchInput)
            setFilterOpen(data.open)
          }}
          positioning="below-end"
        >
          <PopoverTrigger disableButtonEnhancement>
            <Tooltip content="고급 검색 필터" relationship="label">
              <button
                type="button"
                data-testid="search-filter-btn"
                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer flex items-center"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Filter16Regular />
              </button>
            </Tooltip>
          </PopoverTrigger>
          <PopoverSurface style={{ width: 380, padding: 16 }}>
            <form onSubmit={applyFilterForm} className="flex flex-col gap-3">
              <div className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                고급 메일 검색
              </div>

              <div className="grid grid-cols-[72px_1fr] items-center gap-2 text-[12px]">
                <label style={{ color: 'var(--text-secondary)' }}>보낸사람</label>
                <Input size="small" value={from} onChange={(_e, d) => setFrom(d.value)} placeholder="이름 또는 이메일" />

                <label style={{ color: 'var(--text-secondary)' }}>받는사람</label>
                <Input size="small" value={to} onChange={(_e, d) => setTo(d.value)} placeholder="수신자 이메일" />

                <label style={{ color: 'var(--text-secondary)' }}>제목</label>
                <Input size="small" value={subject} onChange={(_e, d) => setSubject(d.value)} placeholder="제목 키워드" />

                <label style={{ color: 'var(--text-secondary)' }}>본문/키워드</label>
                <Input size="small" value={freeText} onChange={(_e, d) => setFreeText(d.value)} placeholder="자유 검색어" />

                <label style={{ color: 'var(--text-secondary)' }}>라벨</label>
                <Input size="small" value={label} onChange={(_e, d) => setLabel(d.value)} placeholder="예: 긴급, 프로젝트" />

                <label style={{ color: 'var(--text-secondary)' }}>기간</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={afterDate}
                    onChange={(e) => setAfterDate(e.target.value)}
                    className="flex-1 text-[12px] px-2 py-1 rounded border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  />
                  <span>~</span>
                  <input
                    type="date"
                    value={beforeDate}
                    onChange={(e) => setBeforeDate(e.target.value)}
                    className="flex-1 text-[12px] px-2 py-1 rounded border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <Checkbox
                  label="첨부파일"
                  checked={hasAttachment}
                  onChange={(_e, d) => setHasAttachment(Boolean(d.checked))}
                />
                <Checkbox
                  label="안 읽음"
                  checked={isUnread}
                  onChange={(_e, d) => setIsUnread(Boolean(d.checked))}
                />
                <Checkbox
                  label="플래그"
                  checked={isFlagged}
                  onChange={(_e, d) => setIsFlagged(Boolean(d.checked))}
                />
              </div>

              {recentSearches.length > 0 && (
                <div className="border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[11px] font-medium mb-1.5 flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                    <History16Regular /> 최근 검색
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setSearchInput(r)
                          setFilterOpen(false)
                          executeRawSearch(r)
                        }}
                        className="text-[11px] px-2 py-0.5 rounded-full border cursor-pointer hover:opacity-80"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-canvas)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button size="small" appearance="subtle" onClick={() => setFilterOpen(false)}>
                  취소
                </Button>
                <Button size="small" appearance="primary" type="submit">
                  검색 적용
                </Button>
              </div>
            </form>
          </PopoverSurface>
        </Popover>
      </div>
    </div>
  )
}
