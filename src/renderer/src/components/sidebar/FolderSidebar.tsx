import React, { useState } from 'react'
import { Button, Input, Tooltip } from '@fluentui/react-components'
import {
  Add16Regular,
  Archive20Regular,
  ChevronDown16Regular,
  ChevronRight16Regular,
  Delete20Regular,
  Drafts20Regular,
  Folder20Regular,
  MailAllRead20Regular,
  MailInbox20Regular,
  Send20Regular,
  ShieldError20Regular,
  Star16Filled,
  Star16Regular,
  Tag16Filled
} from '@fluentui/react-icons'
import type { Folder, FolderSpecialUse } from '@shared/types'
import { useQueryClient } from '@tanstack/react-query'
import {
  QUERY_KEYS,
  useAccountsQuery,
  useFoldersQuery,
  useLabelsQuery,
  useMailMutations
} from '../../hooks/useMailQueries'
import { useUiStore } from '../../store/uiStore'

const LABEL_COLORS = ['#D13438', '#0F6CBD', '#CA5010', '#107C10', '#8764B8', '#038387']

function renderFolderIcon(specialUse: FolderSpecialUse) {
  switch (specialUse) {
    case 'inbox':
      return <MailInbox20Regular />
    case 'sent':
      return <Send20Regular />
    case 'drafts':
      return <Drafts20Regular />
    case 'archive':
      return <Archive20Regular />
    case 'junk':
      return <ShieldError20Regular />
    case 'trash':
      return <Delete20Regular />
    default:
      return <Folder20Regular />
  }
}

export const FolderSidebar: React.FC = () => {
  const qc = useQueryClient()
  const activeView = useUiStore((s) => s.activeView)
  const setActiveView = useUiStore((s) => s.setActiveView)
  const setShowAccountWizard = useUiStore((s) => s.setShowAccountWizard)
  const syncStatuses = useUiStore((s) => s.syncStatuses)
  const pushToast = useUiStore((s) => s.pushToast)

  const { data: accounts = [] } = useAccountsQuery()
  const { data: folders = [] } = useFoldersQuery()
  const { data: labels = [] } = useLabelsQuery()
  const mutations = useMailMutations()

  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({})
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null)
  const [addingLabel, setAddingLabel] = useState(false)
  const [newLabelName, setNewLabelName] = useState('')
  const [newLabelColor, setNewLabelColor] = useState(LABEL_COLORS[1])

  const toggleSection = (key: string) =>
    setCollapsedSections((prev) => ({ ...prev, [key]: !prev[key] }))

  const totalInboxUnread = folders
    .filter((f) => f.specialUse === 'inbox')
    .reduce((acc, f) => acc + f.unreadCount, 0)

  const favoriteFolders = folders.filter((f) => f.isFavorite)

  const handleDropOnFolder = (e: React.DragEvent, folder: Folder) => {
    e.preventDefault()
    setDragOverFolderId(null)
    const raw = e.dataTransfer.getData('application/x-fluentmail-msgids')
    if (!raw) return
    try {
      const ids = JSON.parse(raw) as string[]
      if (Array.isArray(ids) && ids.length > 0) {
        mutations.moveMessages.mutate({ ids, targetFolderId: folder.id })
      }
    } catch {
      // ignore invalid drag payload
    }
  }

  const handleCreateLabel = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetAcc = accounts[0]
    if (!targetAcc || !newLabelName.trim()) return
    try {
      await window.mailApi.createLabel({
        accountId: targetAcc.id,
        name: newLabelName.trim(),
        colorHex: newLabelColor
      })
      void qc.invalidateQueries({ queryKey: QUERY_KEYS.labels })
      setNewLabelName('')
      setAddingLabel(false)
      pushToast('success', `라벨 "${newLabelName.trim()}"을 생성했습니다.`)
    } catch {
      pushToast('error', '동일한 이름의 라벨이 이미 존재합니다.')
    }
  }

  const renderFolderRow = (folder: Folder, showAccountHint = false) => {
    const isSelected = activeView.type === 'folder' && activeView.folderId === folder.id
    const isDragTarget = dragOverFolderId === folder.id
    const indent = folder.parentPath && !showAccountHint ? 16 : 0

    return (
      <div
        key={`${showAccountHint ? 'fav_' : ''}${folder.id}`}
        data-testid={`folder-item-${folder.specialUse}-${folder.id}`}
        onClick={() =>
          setActiveView({ type: 'folder', accountId: folder.accountId, folderId: folder.id })
        }
        onDragOver={(e) => {
          e.preventDefault()
          setDragOverFolderId(folder.id)
        }}
        onDragLeave={() => setDragOverFolderId((cur) => (cur === folder.id ? null : cur))}
        onDrop={(e) => handleDropOnFolder(e, folder)}
        className="group flex items-center justify-between px-2.5 py-1.5 rounded-md cursor-pointer text-[13px] transition-colors relative"
        style={{
          paddingLeft: 10 + indent,
          backgroundColor: isDragTarget
            ? 'var(--brand-subtle)'
            : isSelected
              ? 'var(--bg-selected)'
              : 'transparent',
          color: isSelected ? 'var(--brand-primary)' : 'var(--text-primary)',
          fontWeight: isSelected || folder.unreadCount > 0 ? 600 : 400,
          outline: isDragTarget ? '1px dashed var(--brand-primary)' : 'none'
        }}
      >
        {isSelected && (
          <span
            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          />
        )}
        <div className="flex items-center gap-2 min-w-0">
          <span className="shrink-0 flex items-center opacity-85">
            {renderFolderIcon(folder.specialUse)}
          </span>
          <span className="truncate">{folder.name}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title={folder.isFavorite ? '즐겨찾기 해제' : '즐겨찾기 추가'}
            onClick={(e) => {
              e.stopPropagation()
              mutations.toggleFavoriteFolder.mutate({
                folderId: folder.id,
                isFavorite: !folder.isFavorite
              })
            }}
            className="opacity-0 group-hover:opacity-100 p-0.5 rounded cursor-pointer transition-opacity"
            style={{ color: folder.isFavorite ? '#E6A700' : 'var(--text-secondary)' }}
          >
            {folder.isFavorite ? <Star16Filled /> : <Star16Regular />}
          </button>
          {folder.unreadCount > 0 && (
            <span
              className="text-[11px] font-semibold tabular-nums px-1.5 py-0.2 rounded-full"
              style={{
                backgroundColor: isSelected ? 'var(--brand-primary)' : 'var(--brand-subtle)',
                color: isSelected ? '#FFFFFF' : 'var(--brand-primary)'
              }}
            >
              {folder.unreadCount}
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <aside
      className="flex flex-col h-full select-none"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <div className="flex-1 overflow-y-auto px-2 py-2.5 flex flex-col gap-3">
        {/* Unified All Inboxes */}
        <div
          data-testid="nav-all-inboxes"
          onClick={() => setActiveView({ type: 'all_inboxes' })}
          className="flex items-center justify-between px-2.5 py-2 rounded-md cursor-pointer text-[13px] transition-colors relative"
          style={{
            backgroundColor:
              activeView.type === 'all_inboxes' ? 'var(--bg-selected)' : 'transparent',
            color:
              activeView.type === 'all_inboxes' ? 'var(--brand-primary)' : 'var(--text-primary)',
            fontWeight: activeView.type === 'all_inboxes' || totalInboxUnread > 0 ? 600 : 500
          }}
        >
          {activeView.type === 'all_inboxes' && (
            <span
              className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            />
          )}
          <div className="flex items-center gap-2">
            <MailAllRead20Regular />
            <span>통합 받은편지함</span>
          </div>
          {totalInboxUnread > 0 && (
            <span
              className="text-[11px] font-semibold tabular-nums px-1.5 rounded-full"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: '#FFFFFF'
              }}
            >
              {totalInboxUnread}
            </span>
          )}
        </div>

        {/* Favorites */}
        {favoriteFolders.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => toggleSection('favorites')}
              className="flex items-center gap-1 px-1.5 py-1 text-[11px] font-semibold uppercase tracking-wide w-full cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              {collapsedSections['favorites'] ? <ChevronRight16Regular /> : <ChevronDown16Regular />}
              <span>즐겨찾기</span>
            </button>
            {!collapsedSections['favorites'] && (
              <div className="flex flex-col gap-0.5 mt-0.5">
                {favoriteFolders.map((f) => renderFolderRow(f, true))}
              </div>
            )}
          </div>
        )}

        {/* Per-Account Folder Trees */}
        {accounts.map((acc) => {
          const accFolders = folders.filter((f) => f.accountId === acc.id)
          const secKey = `acc_${acc.id}`
          const status = syncStatuses[acc.id]?.status

          return (
            <div key={acc.id}>
              <button
                type="button"
                onClick={() => toggleSection(secKey)}
                className="flex items-center justify-between gap-1 px-1.5 py-1 text-[12px] font-semibold w-full cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span className="flex items-center gap-1 min-w-0">
                  {collapsedSections[secKey] ? <ChevronRight16Regular /> : <ChevronDown16Regular />}
                  <span className="truncate">{acc.email}</span>
                </span>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  title={status === 'error' ? '동기화 오류' : status === 'offline' ? '오프라인' : '연결됨'}
                  style={{
                    backgroundColor:
                      status === 'error'
                        ? 'var(--status-flag)'
                        : status === 'syncing'
                          ? 'var(--brand-primary)'
                          : status === 'offline'
                            ? 'var(--status-warning)'
                            : 'var(--status-success)'
                  }}
                />
              </button>
              {!collapsedSections[secKey] && (
                <div className="flex flex-col gap-0.5 mt-0.5">
                  {accFolders.map((f) => renderFolderRow(f))}
                </div>
              )}
            </div>
          )
        })}

        {/* Labels / Categories */}
        {accounts.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-1.5 py-1">
              <button
                type="button"
                onClick={() => toggleSection('labels')}
                className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                {collapsedSections['labels'] ? <ChevronRight16Regular /> : <ChevronDown16Regular />}
                <span>라벨</span>
              </button>
              <Tooltip content="새 라벨 만들기" relationship="label">
                <button
                  type="button"
                  onClick={() => setAddingLabel((v) => !v)}
                  className="p-0.5 rounded hover:bg-black/5 cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Add16Regular />
                </button>
              </Tooltip>
            </div>

            {addingLabel && (
              <form
                onSubmit={(e) => void handleCreateLabel(e)}
                className="px-2 py-2 mb-1 rounded-md border flex flex-col gap-2"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)'
                }}
              >
                <Input
                  size="small"
                  value={newLabelName}
                  onChange={(_e, d) => setNewLabelName(d.value)}
                  placeholder="라벨 이름"
                  autoFocus
                />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    {LABEL_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setNewLabelColor(hex)}
                        className="w-4 h-4 rounded-full cursor-pointer"
                        style={{
                          backgroundColor: hex,
                          outline: newLabelColor === hex ? '2px solid var(--text-primary)' : 'none',
                          outlineOffset: 1
                        }}
                      />
                    ))}
                  </div>
                  <Button size="small" appearance="primary" type="submit">
                    추가
                  </Button>
                </div>
              </form>
            )}

            {!collapsedSections['labels'] && (
              <div className="flex flex-col gap-0.5 mt-0.5">
                {labels.map((lbl) => {
                  const isSel = activeView.type === 'label' && activeView.labelId === lbl.id
                  return (
                    <div
                      key={lbl.id}
                      onClick={() =>
                        setActiveView({ type: 'label', accountId: lbl.accountId, labelId: lbl.id })
                      }
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-md cursor-pointer text-[13px] transition-colors"
                      style={{
                        backgroundColor: isSel ? 'var(--bg-selected)' : 'transparent',
                        color: isSel ? 'var(--brand-primary)' : 'var(--text-primary)',
                        fontWeight: isSel ? 600 : 400
                      }}
                    >
                      <Tag16Filled style={{ color: lbl.colorHex }} />
                      <span className="truncate">{lbl.name}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Footer: Add Account */}
      <div
        className="p-2 border-t flex items-center justify-between"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <Button
          data-testid="add-account-sidebar-btn"
          appearance="subtle"
          size="small"
          icon={<Add16Regular />}
          onClick={() => setShowAccountWizard(true)}
          style={{ width: '100%', justifyContent: 'flex-start' }}
        >
          계정 추가 (IMAP/SMTP)
        </Button>
      </div>
    </aside>
  )
}
