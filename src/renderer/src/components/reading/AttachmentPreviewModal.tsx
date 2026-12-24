import React, { useEffect, useState } from 'react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Spinner
} from '@fluentui/react-components'
import {
  ArrowDownload16Regular,
  Dismiss20Regular,
  ZoomIn20Regular,
  ZoomOut20Regular
} from '@fluentui/react-icons'
import type { AttachmentPreviewData } from '@shared/ipc'
import { useUiStore } from '../../store/uiStore'
import { formatFileSize } from '../../utils/formatters'

export const AttachmentPreviewModal: React.FC = () => {
  const attachmentId = useUiStore((s) => s.previewAttachmentId)
  const setPreviewAttachmentId = useUiStore((s) => s.setPreviewAttachmentId)
  const pushToast = useUiStore((s) => s.pushToast)

  const [data, setData] = useState<AttachmentPreviewData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)

  useEffect(() => {
    if (!attachmentId) {
      setData(null)
      setError(null)
      setZoom(1)
      return
    }
    setLoading(true)
    setError(null)
    window.mailApi
      .getAttachmentPreviewData(attachmentId)
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false))
  }, [attachmentId])

  const decodeTextFromDataUrl = (dataUrl: string): string => {
    try {
      const b64 = dataUrl.split(',')[1] || ''
      const binary = atob(b64)
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
      return new TextDecoder('utf-8').decode(bytes)
    } catch {
      return '텍스트를 디코딩할 수 없습니다.'
    }
  }

  return (
    <Dialog
      open={Boolean(attachmentId)}
      onOpenChange={(_e, d) => {
        if (!d.open) setPreviewAttachmentId(null)
      }}
    >
      <DialogSurface style={{ maxWidth: 920, width: '88vw' }}>
        <DialogBody>
          <DialogTitle
            action={
              <div className="flex items-center gap-1">
                {data?.contentType.startsWith('image/') && (
                  <>
                    <Button
                      size="small"
                      appearance="subtle"
                      icon={<ZoomOut20Regular />}
                      onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                    />
                    <Button
                      size="small"
                      appearance="subtle"
                      icon={<ZoomIn20Regular />}
                      onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                    />
                  </>
                )}
                {attachmentId && (
                  <Button
                    size="small"
                    appearance="primary"
                    icon={<ArrowDownload16Regular />}
                    onClick={async () => {
                      const ok = await window.mailApi.saveAttachmentDialog(attachmentId)
                      if (ok) pushToast('success', '파일을 저장했습니다.')
                    }}
                  >
                    저장
                  </Button>
                )}
                <Button
                  size="small"
                  appearance="subtle"
                  icon={<Dismiss20Regular />}
                  onClick={() => setPreviewAttachmentId(null)}
                />
              </div>
            }
          >
            <span className="text-[15px] font-semibold">
              {data ? `${data.filename} (${formatFileSize(data.sizeBytes)})` : '첨부파일 미리보기'}
            </span>
          </DialogTitle>

          <DialogContent>
            <div
              className="flex items-center justify-center rounded-md border overflow-auto mt-2"
              style={{
                minHeight: 380,
                maxHeight: '68vh',
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)'
              }}
            >
              {loading ? (
                <Spinner label="첨부파일 불러오는 중..." />
              ) : error ? (
                <div className="text-[13px] p-6" style={{ color: 'var(--status-flag)' }}>
                  미리보기 오류: {error}
                </div>
              ) : data?.contentType.startsWith('image/') ? (
                <img
                  src={data.dataUrl}
                  alt={data.filename}
                  style={{
                    transform: `scale(${zoom})`,
                    transformOrigin: 'center',
                    maxWidth: '100%',
                    transition: 'transform 120ms ease'
                  }}
                />
              ) : data?.contentType === 'application/pdf' ? (
                <iframe
                  src={data.dataUrl}
                  title={data.filename}
                  style={{ width: '100%', height: '65vh', border: 'none' }}
                />
              ) : data ? (
                <pre
                  className="w-full h-full p-4 text-[12.5px] font-mono whitespace-pre-wrap selectable-text m-0"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {decodeTextFromDataUrl(data.dataUrl)}
                </pre>
              ) : null}
            </div>
          </DialogContent>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
