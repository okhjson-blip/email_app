import React from 'react'
import {
  Button,
  Divider,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Tooltip
} from '@fluentui/react-components'
import {
  Archive20Regular,
  ChatMultiple20Regular,
  Compose20Regular,
  Delete20Regular,
  Dismiss16Regular,
  Flag20Filled,
  Flag20Regular,
  FolderArrowRight20Regular,
  MailRead20Regular,
  MailUnread20Regular,
  Tag20Regular
} from '@fluentui/react-icons'
import type { ThreadSummary } from '@shared/types'
import { useUiStore } from '../../store/uiStore'
import {
  useAccountsQuery,
  useFoldersQuery,
  useLabelsQuery,
  useMailMutations
} from '../../hooks/useMailQueries'

interface CommandBarProps {
  threads: ThreadSummary[]
}

export const CommandBar: React.FC<CommandBarProps> = ({ threads }) => {
  const activeView = useUiStore((s) => s.activeView)
  const selectedThread = useUiStore((s) => s.selectedThread)
  const checkedMessageIds = useUiStore((s) => s.checkedMessageIds)
  const clearCheckedMessages = useUiStore((s) => s.clearCheckedMessages)
  const setSelectedThread = useUiStore((s) => s.setSelectedThread)
  const openCompose = useUiStore((s) => s.openCompose)
  const conversationView = useUiStore((s) => s.settings.conversationView)
  const setConversationView = useUiStore((s) => s.setConversationView)

  const { data: accounts = [] } = useAccountsQuery()
  const { data: folders = [] } = useFoldersQuery()
  const { data: labels = [] } = useLabelsQuery()
  const mutations = useMailMutations()

  const activeThreadObj = selectedThread
    ? threads.find(
        (t) =>
          t.threadId === selectedThread.threadId && t.accountId === selectedThread.accountId
      )
    : undefined

  // Effective target message IDs (batch selection takes priority over focused thread)
  const targetIds =
    checkedMessageIds.length > 0
      ? checkedMessageIds
      : activeThreadObj
        ? activeThreadObj.messageIds
        : []

  const hasTargets = targetIds.length > 0
  const targetAccountId =
    activeThreadObj?.accountId ??
    (activeView.type === 'folder' || activeView.type === 'label'
      ? activeView.accountId
      : accounts[0]?.id)

  const accountFolders = folders.filter((f) => f.accountId === targetAccountId)
  const accountLabels = labels.filter((l) => l.accountId === targetAccountId)
  const archiveFolder = accountFolders.find((f) => f.specialUse === 'archive')

  const isCurrentlyUnread = activeThreadObj ? activeThreadObj.unreadCount > 0 : false
  const isCurrentlyFlagged = activeThreadObj ? activeThreadObj.isFlagged : false

  const handleNewMail = () => {
    const accId = targetAccountId ?? accounts[0]?.id
    if (!accId) return
    openCompose({ kind: 'new', accountId: accId, inline: false })
  }

  const handleDelete = () => {
    if (!hasTargets) return
    mutations.deleteMessages.mutate({ ids: targetIds })
    clearCheckedMessages()
    setSelectedThread(null)
  }

  const handleArchive = () => {
    if (!hasTargets || !archiveFolder) return
    mutations.moveMessages.mutate({ ids: targetIds, targetFolderId: archiveFolder.id })
    clearCheckedMessages()
    setSelectedThread(null)
  }

  return (
    <div
      className="flex items-center justify-between h-[44px] px-3 border-b shrink-0 gap-2"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      <div className="flex items-center gap-1.5 overflow-x-auto">
        <Button
          data-testid="new-mail-btn"
          appearance="primary"
          size="small"
          icon={<Compose20Regular />}
          onClick={handleNewMail}
          disabled={accounts.length === 0}
          style={{ fontWeight: 600, paddingInline: 14, height: 32 }}
        >
          새 메일
        </Button>

        <Divider vertical style={{ height: 20, marginInline: 4 }} />

        <Tooltip content="삭제 (Delete)" relationship="label">
          <Button
            appearance="subtle"
            size="small"
            icon={<Delete20Regular />}
            disabled={!hasTargets}
            onClick={handleDelete}
          >
            삭제
          </Button>
        </Tooltip>

        <Tooltip content="보관 (E)" relationship="label">
          <Button
            appearance="subtle"
            size="small"
            icon={<Archive20Regular />}
            disabled={!hasTargets || !archiveFolder}
            onClick={handleArchive}
          >
            보관
          </Button>
        </Tooltip>

        {/* Move to Folder Menu */}
        <Menu>
          <MenuTrigger disableButtonEnhancement>
            <Button
              appearance="subtle"
              size="small"
              icon={<FolderArrowRight20Regular />}
              disabled={!hasTargets || accountFolders.length === 0}
            >
              이동
            </Button>
          </MenuTrigger>
          <MenuPopover>
            <MenuList>
              {accountFolders.map((f) => (
                <MenuItem
                  key={f.id}
                  onClick={() => {
                    mutations.moveMessages.mutate({ ids: targetIds, targetFolderId: f.id })
                    clearCheckedMessages()
                  }}
                >
                  {f.name}
                </MenuItem>
              ))}
            </MenuList>
          </MenuPopover>
        </Menu>

        <Divider vertical style={{ height: 20, marginInline: 2 }} />

        <Tooltip content={isCurrentlyUnread ? '읽음으로 표시 (Q)' : '안 읽음으로 표시 (U)'} relationship="label">
          <Button
            appearance="subtle"
            size="small"
            icon={isCurrentlyUnread ? <MailRead20Regular /> : <MailUnread20Regular />}
            disabled={!hasTargets}
            onClick={() =>
              mutations.markRead.mutate({ ids: targetIds, isRead: isCurrentlyUnread })
            }
          >
            {isCurrentlyUnread ? '읽음' : '안 읽음'}
          </Button>
        </Tooltip>

        <Tooltip content="플래그 전환 (S)" relationship="label">
          <Button
            appearance="subtle"
            size="small"
            icon={
              isCurrentlyFlagged ? (
                <Flag20Filled style={{ color: 'var(--status-flag)' }} />
              ) : (
                <Flag20Regular />
              )
            }
            disabled={!hasTargets}
            onClick={() =>
              mutations.toggleFlag.mutate({ ids: targetIds, isFlagged: !isCurrentlyFlagged })
            }
          >
            플래그
          </Button>
        </Tooltip>

        {/* Labels Menu */}
        <Menu>
          <MenuTrigger disableButtonEnhancement>
            <Button
              appearance="subtle"
              size="small"
              icon={<Tag20Regular />}
              disabled={!hasTargets || accountLabels.length === 0}
            >
              라벨
            </Button>
          </MenuTrigger>
          <MenuPopover>
            <MenuList>
              {accountLabels.map((lbl) => {
                const already = activeThreadObj?.labels.some((l) => l.id === lbl.id) ?? false
                return (
                  <MenuItem
                    key={lbl.id}
                    onClick={() =>
                      mutations.assignLabel.mutate({
                        ids: targetIds,
                        labelId: lbl.id,
                        assign: !already
                      })
                    }
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block"
                        style={{ backgroundColor: lbl.colorHex }}
                      />
                      <span>{lbl.name}</span>
                      {already && <span className="text-[11px] opacity-60">✓</span>}
                    </span>
                  </MenuItem>
                )
              })}
            </MenuList>
          </MenuPopover>
        </Menu>

        {checkedMessageIds.length > 0 && (
          <div
            className="flex items-center gap-1.5 ml-2 px-2.5 py-0.5 rounded-full text-[12px] font-medium"
            style={{ backgroundColor: 'var(--brand-subtle)', color: 'var(--brand-primary)' }}
          >
            <span>{checkedMessageIds.length}개 선택됨</span>
            <button
              type="button"
              onClick={clearCheckedMessages}
              className="cursor-pointer flex items-center hover:opacity-75"
            >
              <Dismiss16Regular />
            </button>
          </div>
        )}
      </div>

      {/* Right side: Conversation View Toggle */}
      <div className="flex items-center gap-1 shrink-0">
        <Tooltip
          content={conversationView ? '대화 스레드 묶어보기 켜짐' : '개별 메일 보기 켜짐'}
          relationship="label"
        >
          <Button
            appearance={conversationView ? 'secondary' : 'subtle'}
            size="small"
            icon={<ChatMultiple20Regular />}
            onClick={() => setConversationView(!conversationView)}
          >
            스레드 보기
          </Button>
        </Tooltip>
      </div>
    </div>
  )
}
