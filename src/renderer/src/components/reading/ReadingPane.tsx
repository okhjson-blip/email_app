import React, { useEffect, useState } from 'react'
import { Button, Spinner } from '@fluentui/react-components'
import {
  ArrowForward20Regular,
  ArrowReply20Regular,
  ArrowReplyAll20Regular,
  ChevronDoubleDown20Regular,
  ChevronDoubleUp20Regular,
  Edit20Regular,
  Mail24Regular
} from '@fluentui/react-icons'
import { useUiStore } from '../../store/uiStore'
import { useThreadDetailQuery } from '../../hooks/useMailQueries'
import { ThreadMessageCard } from './ThreadMessageCard'
import { ComposeEditor } from '../compose/ComposeEditor'

interface ReadingPaneProps {
  resolvedDark: boolean
}

export const ReadingPane: React.FC<ReadingPaneProps> = ({ resolvedDark }) => {
  const selectedThread = useUiStore((s) => s.selectedThread)
  const composeSession = useUiStore((s) => s.composeSession)
  const openCompose = useUiStore((s) => s.openCompose)

  const { data: messages = [], isLoading } = useThreadDetailQuery(
    selectedThread?.threadId,
    selectedThread?.accountId
  )

  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())

  // Automatically expand unread messages and the latest message in the thread
  useEffect(() => {
    if (messages.length === 0) return
    const next = new Set<string>()
    messages.forEach((m, idx) => {
      if (!m.isRead || idx === messages.length - 1) {
        next.add(m.id)
      }
    })
    setExpandedIds(next)
  }, [messages])

  // Standalone full-pane Compose mode (New Mail or Pop-out Draft)
  if (composeSession && !composeSession.inline) {
    return (
      <section
        className="flex flex-col h-full overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)' }}
        aria-label="메일 작성"
      >
        <ComposeEditor session={composeSession} />
      </section>
    )
  }

  if (!selectedThread) {
    return (
      <section
        className="flex flex-col items-center justify-center h-full gap-3 px-8 text-center"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center"
          style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
        >
          <Mail24Regular style={{ color: 'var(--brand-primary)', width: 32, height: 32 }} />
        </div>
        <div className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          읽을 메일을 선택하세요
        </div>
        <div className="text-[13px] max-w-[340px]" style={{ color: 'var(--text-secondary)' }}>
          좌측 목록에서 메일을 클릭하거나 키보드 <kbd className="px-1.5 py-0.5 rounded border text-[11px]">J</kbd> /{' '}
          <kbd className="px-1.5 py-0.5 rounded border text-[11px]">K</kbd>로 빠르게 탐색하고,{' '}
          <kbd className="px-1.5 py-0.5 rounded border text-[11px]">Ctrl+K</kbd>로 커맨드 팔레트를 열 수 있습니다.
        </div>
      </section>
    )
  }

  if (isLoading) {
    return (
      <section
        className="flex flex-col items-center justify-center h-full gap-2"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        <Spinner label="메일 본문을 불러오는 중..." />
      </section>
    )
  }

  if (messages.length === 0) {
    return (
      <section
        className="flex items-center justify-center h-full text-[13px]"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
      >
        선택한 대화를 찾을 수 없습니다.
      </section>
    )
  }

  const latest = messages[messages.length - 1]
  const allLabels = Array.from(
    new Map(messages.flatMap((m) => m.labels).map((l) => [l.id, l])).values()
  )
  const allExpanded = messages.every((m) => expandedIds.has(m.id))

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set([latest.id]))
    } else {
      setExpandedIds(new Set(messages.map((m) => m.id)))
    }
  }

  const handleToggleOne = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id) && next.size > 1) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  return (
    <section
      className="flex flex-col h-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
      aria-label="메일 읽기 창"
    >
      {/* Thread Subject Header */}
      <div
        className="px-5 py-3.5 border-b shrink-0 flex items-start justify-between gap-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="min-w-0 flex-1">
          <h1
            data-testid="reading-pane-subject"
            className="text-[18px] font-semibold leading-snug selectable-text m-0"
            style={{ color: 'var(--text-primary)' }}
          >
            {latest.subject}
          </h1>
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            {messages.length > 1 && (
              <span
                className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                대화 {messages.length}건
              </span>
            )}
            {allLabels.map((lbl) => (
              <span
                key={lbl.id}
                className="text-[11px] font-medium px-2 py-0.5 rounded-full text-white"
                style={{ backgroundColor: lbl.colorHex }}
              >
                {lbl.name}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {latest.isDraft && (
            <Button
              size="small"
              appearance="primary"
              icon={<Edit20Regular />}
              onClick={() =>
                openCompose({
                  kind: 'draft',
                  accountId: latest.accountId,
                  sourceMessage: latest,
                  inline: false
                })
              }
            >
              임시저장 계속 작성
            </Button>
          )}
          {messages.length > 1 && (
            <Button
              size="small"
              appearance="subtle"
              icon={allExpanded ? <ChevronDoubleUp20Regular /> : <ChevronDoubleDown20Regular />}
              onClick={toggleAll}
            >
              {allExpanded ? '모두 접기' : '모두 펼치기'}
            </Button>
          )}
        </div>
      </div>

      {/* Thread Messages + Inline Reply */}
      <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
        {messages.map((msg) => (
          <ThreadMessageCard
            key={msg.id}
            message={msg}
            expanded={expandedIds.has(msg.id)}
            onToggleExpand={() => handleToggleOne(msg.id)}
            resolvedDark={resolvedDark}
            onReply={(kind) =>
              openCompose({
                kind,
                accountId: msg.accountId,
                sourceMessage: msg,
                inline: true
              })
            }
          />
        ))}

        {/* Inline Quick Reply Bar or Inline TipTap Editor */}
        {composeSession && composeSession.inline ? (
          <div
            className="shrink-0 rounded-lg border overflow-hidden mt-1"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--brand-primary)',
              boxShadow: 'var(--shadow-card)'
            }}
          >
            <ComposeEditor session={composeSession} />
          </div>
        ) : (
          <div
            className="shrink-0 flex items-center gap-2 pt-2 pb-4"
          >
            <Button
              data-testid="inline-reply-btn"
              appearance="secondary"
              size="small"
              icon={<ArrowReply20Regular />}
              onClick={() =>
                openCompose({
                  kind: 'reply',
                  accountId: latest.accountId,
                  sourceMessage: latest,
                  inline: true
                })
              }
            >
              답장
            </Button>
            <Button
              appearance="secondary"
              size="small"
              icon={<ArrowReplyAll20Regular />}
              onClick={() =>
                openCompose({
                  kind: 'replyAll',
                  accountId: latest.accountId,
                  sourceMessage: latest,
                  inline: true
                })
              }
            >
              전체 답장
            </Button>
            <Button
              appearance="secondary"
              size="small"
              icon={<ArrowForward20Regular />}
              onClick={() =>
                openCompose({
                  kind: 'forward',
                  accountId: latest.accountId,
                  sourceMessage: latest,
                  inline: true
                })
              }
            >
              전달
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
