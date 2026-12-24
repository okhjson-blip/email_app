import React, { useState } from 'react'
import { Button, Tooltip } from '@fluentui/react-components'
import {
  ArrowForward16Regular,
  ArrowReply16Regular,
  ArrowReplyAll16Regular,
  Attach16Regular,
  ChevronDown16Regular,
  ChevronUp16Regular,
  Flag16Filled,
  Flag16Regular,
  WeatherSunny16Regular
} from '@fluentui/react-icons'
import type { MessageDetail } from '@shared/types'
import { formatFullDateTime, formatListTime, getAvatarColor, getInitials } from '../../utils/formatters'
import { useUiStore } from '../../store/uiStore'
import { useMailMutations } from '../../hooks/useMailQueries'
import { SafeHtmlViewer } from './SafeHtmlViewer'
import { AttachmentBar } from './AttachmentBar'

interface ThreadMessageCardProps {
  message: MessageDetail
  expanded: boolean
  onToggleExpand: () => void
  resolvedDark: boolean
  onReply: (kind: 'reply' | 'replyAll' | 'forward') => void
}

export const ThreadMessageCard: React.FC<ThreadMessageCardProps> = ({
  message,
  expanded,
  onToggleExpand,
  resolvedDark,
  onReply
}) => {
  const settings = useUiStore((s) => s.settings)
  const trustSender = useUiStore((s) => s.trustSender)
  const mutations = useMailMutations()

  const [showRecipients, setShowRecipients] = useState(false)
  const [forceLightCanvas, setForceLightCanvas] = useState(false)

  const avatarColor = getAvatarColor(message.fromAddress || message.fromName)
  const initials = getInitials(message.fromName, message.fromAddress)
  const isSenderTrusted = settings.trustedSenders.includes(message.fromAddress.toLowerCase())

  if (!expanded) {
    return (
      <div
        onClick={onToggleExpand}
        className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border cursor-pointer transition-colors hover:opacity-95"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-semibold shrink-0"
            style={{ backgroundColor: avatarColor }}
          >
            {initials}
          </div>
          <span className="text-[13px] font-semibold shrink-0" style={{ color: 'var(--text-primary)' }}>
            {message.fromName || message.fromAddress}
          </span>
          <span className="text-[12.5px] truncate" style={{ color: 'var(--text-secondary)' }}>
            {message.snippet}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {message.attachments.length > 0 && (
            <Attach16Regular style={{ color: 'var(--text-secondary)' }} />
          )}
          <span className="text-[11.5px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {formatListTime(message.dateTs)}
          </span>
        </div>
      </div>
    )
  }

  return (
    <article
      className="shrink-0 rounded-lg border overflow-hidden transition-shadow"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)'
      }}
    >
      {/* Message Header */}
      <div
        className="flex items-start justify-between gap-3 px-4 py-3 border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="flex items-start gap-3 min-w-0 cursor-pointer flex-1"
          onClick={onToggleExpand}
        >
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-white text-[13px] font-semibold shrink-0 mt-0.5"
            style={{ backgroundColor: avatarColor }}
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="text-[14px] font-semibold selectable-text"
                style={{ color: 'var(--text-primary)' }}
              >
                {message.fromName || message.fromAddress}
              </span>
              <span
                className="text-[12px] selectable-text"
                style={{ color: 'var(--text-secondary)' }}
              >
                &lt;{message.fromAddress}&gt;
              </span>
            </div>

            <div className="flex items-center gap-1.5 mt-0.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              <span className="truncate">
                받는사람:{' '}
                {message.to.map((t) => t.name || t.address).join(', ') || '(없음)'}
              </span>
              {(message.cc.length > 0 || message.to.length > 1) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowRecipients((v) => !v)
                  }}
                  className="p-0.5 rounded hover:bg-black/5 cursor-pointer flex items-center"
                >
                  {showRecipients ? <ChevronUp16Regular /> : <ChevronDown16Regular />}
                </button>
              )}
            </div>

            {showRecipients && (
              <div
                className="mt-2 p-2 rounded text-[12px] flex flex-col gap-1 selectable-text"
                style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div>
                  <strong>받는사람:</strong>{' '}
                  {message.to.map((a) => `${a.name} <${a.address}>`).join(', ')}
                </div>
                {message.cc.length > 0 && (
                  <div>
                    <strong>참조:</strong>{' '}
                    {message.cc.map((a) => `${a.name} <${a.address}>`).join(', ')}
                  </div>
                )}
                <div>
                  <strong>날짜:</strong> {formatFullDateTime(message.dateTs)}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <span className="text-[11.5px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {formatFullDateTime(message.dateTs)}
          </span>
          <div className="flex items-center gap-0.5">
            <Tooltip content="답장 (R)" relationship="label">
              <Button
                size="small"
                appearance="subtle"
                icon={<ArrowReply16Regular />}
                onClick={() => onReply('reply')}
              />
            </Tooltip>
            <Tooltip content="전체 답장 (A)" relationship="label">
              <Button
                size="small"
                appearance="subtle"
                icon={<ArrowReplyAll16Regular />}
                onClick={() => onReply('replyAll')}
              />
            </Tooltip>
            <Tooltip content="전달 (F)" relationship="label">
              <Button
                size="small"
                appearance="subtle"
                icon={<ArrowForward16Regular />}
                onClick={() => onReply('forward')}
              />
            </Tooltip>
            <Tooltip content="플래그" relationship="label">
              <Button
                size="small"
                appearance="subtle"
                icon={
                  message.isFlagged ? (
                    <Flag16Filled style={{ color: 'var(--status-flag)' }} />
                  ) : (
                    <Flag16Regular />
                  )
                }
                onClick={() =>
                  mutations.toggleFlag.mutate({
                    ids: [message.id],
                    isFlagged: !message.isFlagged
                  })
                }
              />
            </Tooltip>
            {resolvedDark && message.htmlBody && (
              <Tooltip
                content={forceLightCanvas ? '다크 본문 배경으로 보기' : '밝은 배경으로 본문 보기'}
                relationship="label"
              >
                <Button
                  size="small"
                  appearance={forceLightCanvas ? 'secondary' : 'subtle'}
                  icon={<WeatherSunny16Regular />}
                  onClick={() => setForceLightCanvas((v) => !v)}
                />
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {/* Message Body */}
      <div className="px-4 py-3.5">
        <AttachmentBar messageId={message.id} attachments={message.attachments} />

        {message.htmlBody ? (
          <SafeHtmlViewer
            html={message.htmlBody}
            inlineCidMap={message.inlineCidMap}
            senderEmail={message.fromAddress}
            blockExternalImages={settings.blockExternalImages}
            isSenderTrusted={isSenderTrusted}
            darkMode={resolvedDark}
            forceLightCanvas={forceLightCanvas}
            onTrustSender={trustSender}
          />
        ) : (
          <pre
            className="whitespace-pre-wrap font-sans text-[14px] leading-relaxed selectable-text m-0"
            style={{ color: 'var(--text-primary)' }}
          >
            {message.textBody || '(본문이 비어 있습니다)'}
          </pre>
        )}
      </div>
    </article>
  )
}
