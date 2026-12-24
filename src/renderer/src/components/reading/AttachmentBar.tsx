import React from 'react'
import { Button, Tooltip } from '@fluentui/react-components'
import {
  ArrowDownload16Regular,
  Document16Regular,
  DocumentPdf16Regular,
  DocumentTable16Regular,
  Eye16Regular,
  FolderArrowUp16Regular,
  Image16Regular
} from '@fluentui/react-icons'
import type { AttachmentMeta } from '@shared/types'
import { formatFileSize } from '../../utils/formatters'
import { useUiStore } from '../../store/uiStore'

interface AttachmentBarProps {
  messageId: string
  attachments: AttachmentMeta[]
}

function getFileIcon(contentType: string, filename: string) {
  const lower = `${contentType} ${filename}`.toLowerCase()
  if (lower.includes('image/') || /\.(png|jpe?g|gif|webp|svg)$/.test(lower)) {
    return <Image16Regular style={{ color: '#0F6CBD' }} />
  }
  if (lower.includes('pdf')) {
    return <DocumentPdf16Regular style={{ color: '#D13438' }} />
  }
  if (lower.includes('csv') || lower.includes('excel') || lower.includes('spreadsheet')) {
    return <DocumentTable16Regular style={{ color: '#107C10' }} />
  }
  return <Document16Regular style={{ color: 'var(--text-secondary)' }} />
}

function isPreviewable(att: AttachmentMeta): boolean {
  const ct = att.contentType.toLowerCase()
  return (
    ct.startsWith('image/') ||
    ct === 'application/pdf' ||
    ct.startsWith('text/') ||
    ct === 'application/json'
  )
}

export const AttachmentBar: React.FC<AttachmentBarProps> = ({ messageId, attachments }) => {
  const setPreviewAttachmentId = useUiStore((s) => s.setPreviewAttachmentId)
  const pushToast = useUiStore((s) => s.pushToast)

  if (attachments.length === 0) return null

  const handleSaveOne = async (att: AttachmentMeta) => {
    try {
      const ok = await window.mailApi.saveAttachmentDialog(att.id)
      if (ok) pushToast('success', `"${att.filename}" 파일을 저장했습니다.`)
    } catch (err) {
      pushToast('error', `저장 실패: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const handleSaveAll = async () => {
    try {
      const count = await window.mailApi.saveAllAttachmentsDialog(messageId)
      if (count > 0) pushToast('success', `첨부파일 ${count}개를 모두 저장했습니다.`)
    } catch (err) {
      pushToast('error', `일괄 저장 실패: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <div
      className="flex flex-col gap-2 py-2.5 px-3 rounded-md border mb-3"
      style={{
        backgroundColor: 'var(--bg-surface-alt)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
          첨부파일 {attachments.length}개
        </span>
        {attachments.length > 1 && (
          <Button
            size="small"
            appearance="subtle"
            icon={<FolderArrowUp16Regular />}
            onClick={() => void handleSaveAll()}
          >
            모두 저장
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {attachments.map((att) => (
          <div
            key={att.id}
            data-testid={`attachment-chip-${att.filename}`}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-[12px] max-w-[280px] transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)'
            }}
          >
            <span className="shrink-0 flex items-center">
              {getFileIcon(att.contentType, att.filename)}
            </span>
            <div className="min-w-0 flex-1">
              <div
                className="truncate font-medium"
                style={{ color: 'var(--text-primary)' }}
                title={att.filename}
              >
                {att.filename}
              </div>
              <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {formatFileSize(att.sizeBytes)}
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              {isPreviewable(att) && (
                <Tooltip content="미리보기" relationship="label">
                  <button
                    type="button"
                    data-testid={`attachment-preview-btn-${att.filename}`}
                    onClick={() => setPreviewAttachmentId(att.id)}
                    className="p-1 rounded hover:bg-black/10 cursor-pointer flex items-center"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Eye16Regular />
                  </button>
                </Tooltip>
              )}
              <Tooltip content="저장" relationship="label">
                <button
                  type="button"
                  onClick={() => void handleSaveOne(att)}
                  className="p-1 rounded hover:bg-black/10 cursor-pointer flex items-center"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <ArrowDownload16Regular />
                </button>
              </Tooltip>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
