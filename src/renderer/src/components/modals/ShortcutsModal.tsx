import React from 'react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle
} from '@fluentui/react-components'
import { Dismiss20Regular } from '@fluentui/react-icons'
import { useUiStore } from '../../store/uiStore'

const SHORTCUTS: Array<{ keys: string; desc: string }> = [
  { keys: 'N', desc: '새 메일 작성' },
  { keys: 'Ctrl + Enter', desc: '작성 중인 메일 발송' },
  { keys: 'R / A / F', desc: '답장 / 전체 답장 / 전달' },
  { keys: 'J / ↓ , K / ↑', desc: '다음 / 이전 메일 선택' },
  { keys: 'E', desc: '보관함으로 이동 (Archive)' },
  { keys: 'Delete / #', desc: '휴지통 이동 (삭제)' },
  { keys: 'S', desc: '플래그(중요 표시) 전환' },
  { keys: 'Q / U', desc: '읽음 / 안 읽음으로 표시' },
  { keys: 'Ctrl + E 또는 /', desc: '검색바 포커스' },
  { keys: 'Ctrl + K', desc: '커맨드 팔레트 열기' },
  { keys: 'G → I / S / D', desc: '받은편지함 / 보낸편지함 / 임시보관함 이동' },
  { keys: '?', desc: '단축키 도움말 보기' }
]

export const ShortcutsModal: React.FC = () => {
  const open = useUiStore((s) => s.showShortcutsModal)
  const setOpen = useUiStore((s) => s.setShowShortcutsModal)

  return (
    <Dialog open={open} onOpenChange={(_e, d) => setOpen(d.open)}>
      <DialogSurface style={{ maxWidth: 560, width: '90vw' }}>
        <DialogBody>
          <DialogTitle
            action={
              <Button
                size="small"
                appearance="subtle"
                icon={<Dismiss20Regular />}
                onClick={() => setOpen(false)}
              />
            }
          >
            키보드 단축키
          </DialogTitle>
          <DialogContent>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 pt-2 text-[13px]">
              {SHORTCUTS.map((s) => (
                <div
                  key={s.keys}
                  className="flex items-center justify-between gap-2 pb-1.5 border-b"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>{s.desc}</span>
                  <kbd
                    className="px-1.5 py-0.5 rounded border text-[11px] font-mono shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    {s.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </DialogContent>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
