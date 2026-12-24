import React from 'react'
import { Button } from '@fluentui/react-components'
import {
  ArrowUndo16Regular,
  CheckmarkCircle16Filled,
  Dismiss16Regular,
  ErrorCircle16Filled,
  Info16Filled
} from '@fluentui/react-icons'
import { useUiStore } from '../../store/uiStore'

export const ToastOverlay: React.FC = () => {
  const pendingSends = useUiStore((s) => s.pendingSends)
  const removePendingSend = useUiStore((s) => s.removePendingSend)
  const openCompose = useUiStore((s) => s.openCompose)
  const toasts = useUiStore((s) => s.toasts)
  const dismissToast = useUiStore((s) => s.dismissToast)
  const pushToast = useUiStore((s) => s.pushToast)

  if (pendingSends.length === 0 && toasts.length === 0) return null

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[100] flex flex-col items-center gap-2 pointer-events-none">
      {/* Undo Send Countdown Toasts */}
      {pendingSends.map((item) => (
        <div
          key={item.id}
          data-testid="undo-send-toast"
          className="pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-lg border text-[13px] min-w-[320px] justify-between"
          style={{
            backgroundColor: '#242424',
            color: '#FFFFFF',
            borderColor: '#479EF5',
            boxShadow: 'var(--shadow-popover)'
          }}
        >
          <span>
            메일 발송 중... <strong className="tabular-nums">({item.remainingSec}초)</strong>
          </span>
          <Button
            data-testid="undo-send-cancel-btn"
            size="small"
            appearance="primary"
            icon={<ArrowUndo16Regular />}
            onClick={() => {
              if (item.timerId) window.clearInterval(item.timerId)
              removePendingSend(item.id)
              void window.mailApi.saveDraft(item.payload).then(async (draftId) => {
                const msgs = await window.mailApi.getThreadMessages(draftId, item.payload.accountId)
                openCompose({
                  kind: 'draft',
                  accountId: item.payload.accountId,
                  sourceMessage: msgs[0],
                  inline: false
                })
                pushToast('info', '발송을 취소하고 작성 화면으로 되돌렸습니다.')
              })
            }}
          >
            실행 취소
          </Button>
        </div>
      ))}

      {/* Standard Toasts */}
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2 rounded-lg border text-[13px]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-popover)'
          }}
        >
          {t.kind === 'success' ? (
            <CheckmarkCircle16Filled style={{ color: 'var(--status-success)' }} />
          ) : t.kind === 'error' ? (
            <ErrorCircle16Filled style={{ color: 'var(--status-flag)' }} />
          ) : (
            <Info16Filled style={{ color: 'var(--brand-primary)' }} />
          )}
          <span>{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="p-0.5 rounded hover:opacity-75 cursor-pointer flex items-center"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Dismiss16Regular />
          </button>
        </div>
      ))}
    </div>
  )
}
