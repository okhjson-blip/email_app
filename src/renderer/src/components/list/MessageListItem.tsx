import React from 'react'
import { Checkbox, Tooltip } from '@fluentui/react-components'
import {
  Archive16Regular,
  Attach16Regular,
  Delete16Regular,
  Flag16Filled,
  Flag16Regular,
  MailRead16Regular,
  MailUnread16Regular
} from '@fluentui/react-icons'
import type { DensityMode, ThreadSummary } from '@shared/types'
import { formatListTime, getAvatarColor, getInitials } from '../../utils/formatters'

interface MessageListItemProps {
  thread: ThreadSummary
  density: DensityMode
  isSelected: boolean
  isChecked: boolean
  multiSelectActive: boolean
  onSelect: () => void
  onToggleCheck: () => void
  onQuickRead: () => void
  onQuickFlag: () => void
  onQuickArchive: () => void
  onQuickDelete: () => void
}

export const MessageListItem: React.FC<MessageListItemProps> = ({
  thread,
  density,
  isSelected,
  isChecked,
  multiSelectActive,
  onSelect,
  onToggleCheck,
  onQuickRead,
  onQuickFlag,
  onQuickArchive,
  onQuickDelete
}) => {
  const isUnread = thread.unreadCount > 0
  const primarySender = thread.participants[thread.participants.length - 1] ?? {
    name: '알 수 없음',
    address: ''
  }
  const senderDisplay =
    thread.participants.length > 1
      ? thread.participants.map((p) => p.name.split(' ')[0]).slice(0, 3).join(', ')
      : primarySender.name || primarySender.address

  const avatarBg = getAvatarColor(primarySender.address || primarySender.name)
  const initials = getInitials(primarySender.name, primarySender.address)

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData(
      'application/x-fluentmail-msgids',
      JSON.stringify(thread.messageIds)
    )
    e.dataTransfer.effectAllowed = 'move'
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onClick={onSelect}
      data-testid={`thread-item-${thread.threadId}`}
      className="group relative flex items-start gap-2.5 px-3 border-b cursor-pointer transition-colors"
      style={{
        height:
          density === 'compact' ? 48 : density === 'roomy' ? 102 : 78,
        paddingTop: density === 'compact' ? 6 : 9,
        paddingBottom: density === 'compact' ? 6 : 9,
        backgroundColor: isSelected
          ? 'var(--bg-selected)'
          : isChecked
            ? 'var(--bg-selected)'
            : 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      {/* Left 3px Outlook Unread Indicator Bar */}
      {isUnread && (
        <span
          className="absolute left-0 top-0 bottom-0 w-[3px]"
          style={{ backgroundColor: 'var(--brand-primary)' }}
        />
      )}

      {/* Avatar / Checkbox swapper */}
      <div
        className="relative shrink-0 mt-0.5 flex items-center justify-center"
        style={{ width: density === 'compact' ? 26 : 32, height: density === 'compact' ? 26 : 32 }}
        onClick={(e) => {
          e.stopPropagation()
          onToggleCheck()
        }}
      >
        <div
          className={`w-full h-full rounded-full flex items-center justify-center text-white font-semibold transition-opacity ${
            multiSelectActive || isChecked ? 'opacity-0' : 'opacity-100 group-hover:opacity-0'
          }`}
          style={{
            backgroundColor: avatarBg,
            fontSize: density === 'compact' ? 10 : 12
          }}
        >
          {initials}
        </div>
        <div
          className={`absolute inset-0 flex items-center justify-center transition-opacity ${
            multiSelectActive || isChecked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <Checkbox
            checked={isChecked}
            onChange={() => onToggleCheck()}
            onClick={(e) => e.stopPropagation()}
            aria-label="메일 선택"
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        {/* Row 1: Sender + Thread Count + Time / Hover Quick Actions */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="truncate text-[13px]"
              style={{
                color: 'var(--text-primary)',
                fontWeight: isUnread ? 600 : 400
              }}
            >
              {senderDisplay}
            </span>
            {thread.messageCount > 1 && (
              <span
                className="text-[11px] font-semibold px-1.5 rounded tabular-nums shrink-0"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                {thread.messageCount}
              </span>
            )}
          </div>

          {/* Timestamp (hidden on hover when Quick Actions show) */}
          <span
            className="text-[11px] tabular-nums shrink-0 group-hover:hidden"
            style={{
              color: isUnread ? 'var(--brand-primary)' : 'var(--text-secondary)',
              fontWeight: isUnread ? 600 : 400
            }}
          >
            {formatListTime(thread.latestDateTs)}
          </span>

          {/* Outlook Signature Hover Quick Actions */}
          <div
            className="hidden group-hover:flex items-center gap-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <Tooltip content={isUnread ? '읽음 표시' : '안 읽음 표시'} relationship="label">
              <button
                type="button"
                onClick={onQuickRead}
                className="p-1 rounded hover:bg-black/10 cursor-pointer flex items-center"
                style={{ color: 'var(--text-secondary)' }}
              >
                {isUnread ? <MailRead16Regular /> : <MailUnread16Regular />}
              </button>
            </Tooltip>
            <Tooltip content="플래그" relationship="label">
              <button
                type="button"
                onClick={onQuickFlag}
                className="p-1 rounded hover:bg-black/10 cursor-pointer flex items-center"
                style={{ color: thread.isFlagged ? 'var(--status-flag)' : 'var(--text-secondary)' }}
              >
                {thread.isFlagged ? <Flag16Filled /> : <Flag16Regular />}
              </button>
            </Tooltip>
            <Tooltip content="보관" relationship="label">
              <button
                type="button"
                onClick={onQuickArchive}
                className="p-1 rounded hover:bg-black/10 cursor-pointer flex items-center"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Archive16Regular />
              </button>
            </Tooltip>
            <Tooltip content="삭제" relationship="label">
              <button
                type="button"
                onClick={onQuickDelete}
                className="p-1 rounded hover:bg-black/10 cursor-pointer flex items-center"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Delete16Regular />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Row 2: Subject + Attachment Clip + Flag + Labels */}
        <div className="flex items-center justify-between gap-1.5 mt-0.5">
          <span
            className="truncate text-[13px]"
            style={{
              color: isUnread ? 'var(--brand-primary)' : 'var(--text-primary)',
              fontWeight: isUnread ? 600 : 400
            }}
          >
            {thread.subject}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {thread.labels.slice(0, 2).map((lbl) => (
              <span
                key={lbl.id}
                className="w-2 h-2 rounded-full inline-block"
                title={lbl.name}
                style={{ backgroundColor: lbl.colorHex }}
              />
            ))}
            {thread.hasAttachments && (
              <Attach16Regular style={{ color: 'var(--text-secondary)' }} />
            )}
            {thread.isFlagged && (
              <Flag16Filled style={{ color: 'var(--status-flag)' }} />
            )}
          </div>
        </div>

        {/* Row 3: Snippet (shown in Cozy & Roomy) */}
        {density !== 'compact' && (
          <div
            className={`text-[12px] mt-0.5 ${density === 'roomy' ? 'line-clamp-2' : 'truncate'}`}
            style={{ color: 'var(--text-secondary)', lineHeight: '1.35' }}
          >
            {thread.snippet || '(본문 미리보기 없음)'}
          </div>
        )}

        {/* Row 4 (Roomy only): Attachment chips */}
        {density === 'roomy' && thread.attachmentsPreview.length > 0 && (
          <div className="flex items-center gap-1 mt-1 overflow-hidden">
            {thread.attachmentsPreview.slice(0, 2).map((att) => (
              <span
                key={att.id}
                className="text-[11px] px-1.5 py-0.2 rounded border truncate max-w-[140px]"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-secondary)'
                }}
              >
                📎 {att.filename}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
