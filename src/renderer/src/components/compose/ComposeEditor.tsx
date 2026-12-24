import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Link from '@tiptap/extension-link'
import TextAlign from '@tiptap/extension-text-align'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Image from '@tiptap/extension-image'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import Placeholder from '@tiptap/extension-placeholder'
import { Button, Dropdown, Option, Tooltip } from '@fluentui/react-components'
import {
  Attach16Regular,
  Delete16Regular,
  Dismiss12Regular,
  FullScreenMaximize16Regular,
  Send16Filled
} from '@fluentui/react-icons'
import type { ComposeAttachmentInput, ComposePayload, EmailAddress } from '@shared/types'
import { useUiStore, type ComposeSession } from '../../store/uiStore'
import { useAccountsQuery, useMailMutations } from '../../hooks/useMailQueries'
import { formatFileSize, formatFullDateTime } from '../../utils/formatters'
import { RecipientInput } from './RecipientInput'
import { ComposeToolbar } from './ComposeToolbar'

interface ComposeEditorProps {
  session: ComposeSession
}

function buildInitialState(
  session: ComposeSession,
  accountEmail: string,
  signatureHtml: string
): {
  to: EmailAddress[]
  cc: EmailAddress[]
  bcc: EmailAddress[]
  subject: string
  html: string
  inReplyTo?: string
  references?: string[]
  draftId?: string
} {
  const src = session.sourceMessage
  const sig = signatureHtml ? `<p></p>${signatureHtml}` : '<p></p>'

  if (session.kind === 'draft' && src) {
    return {
      to: src.to,
      cc: src.cc,
      bcc: src.bcc,
      subject: src.subject,
      html: src.htmlBody || `<p>${src.textBody}</p>`,
      inReplyTo: src.inReplyTo ?? undefined,
      references: src.references,
      draftId: src.id
    }
  }

  if (src && (session.kind === 'reply' || session.kind === 'replyAll')) {
    const subj = /^re:/i.test(src.subject) ? src.subject : `Re: ${src.subject}`
    const to: EmailAddress[] = [{ name: src.fromName || src.fromAddress, address: src.fromAddress }]
    const cc: EmailAddress[] =
      session.kind === 'replyAll'
        ? [...src.to, ...src.cc].filter(
            (a) =>
              a.address.toLowerCase() !== accountEmail.toLowerCase() &&
              a.address.toLowerCase() !== src.fromAddress.toLowerCase()
          )
        : []
    const refs = [...src.references, ...(src.messageIdHeader ? [src.messageIdHeader] : [])]
    const quoted = `<p></p>${sig}<blockquote><p><strong>${src.fromName || src.fromAddress}</strong> (${formatFullDateTime(src.dateTs)}) 작성:</p>${src.htmlBody || `<p>${src.textBody}</p>`}</blockquote>`
    return {
      to,
      cc,
      bcc: [],
      subject: subj,
      html: quoted,
      inReplyTo: src.messageIdHeader ?? undefined,
      references: refs
    }
  }

  if (src && session.kind === 'forward') {
    const subj = /^fwd?:/i.test(src.subject) ? src.subject : `Fwd: ${src.subject}`
    const quoted = `<p></p>${sig}<blockquote><p><strong>---------- 전달된 메일 ----------</strong><br/>보낸사람: ${src.fromName} &lt;${src.fromAddress}&gt;<br/>날짜: ${formatFullDateTime(src.dateTs)}<br/>제목: ${src.subject}</p>${src.htmlBody || `<p>${src.textBody}</p>`}</blockquote>`
    return {
      to: [],
      cc: [],
      bcc: [],
      subject: subj,
      html: quoted
    }
  }

  return {
    to: [],
    cc: [],
    bcc: [],
    subject: '',
    html: sig
  }
}

export const ComposeEditor: React.FC<ComposeEditorProps> = ({ session }) => {
  const { data: accounts = [] } = useAccountsQuery()
  const closeCompose = useUiStore((s) => s.closeCompose)
  const openCompose = useUiStore((s) => s.openCompose)
  const settings = useUiStore((s) => s.settings)
  const addPendingSend = useUiStore((s) => s.addPendingSend)
  const tickPendingSend = useUiStore((s) => s.tickPendingSend)
  const removePendingSend = useUiStore((s) => s.removePendingSend)
  const pushToast = useUiStore((s) => s.pushToast)
  const mutations = useMailMutations()

  const [accountId, setAccountId] = useState(session.accountId || accounts[0]?.id || '')
  const currentAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) ?? accounts[0],
    [accounts, accountId]
  )

  const initial = useMemo(
    () =>
      buildInitialState(
        session,
        currentAccount?.email ?? '',
        currentAccount?.signatureHtml ?? ''
      ),
    // Only compute once per compose session ID
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session.id]
  )

  const [to, setTo] = useState<EmailAddress[]>(initial.to)
  const [cc, setCc] = useState<EmailAddress[]>(initial.cc)
  const [bcc, setBcc] = useState<EmailAddress[]>(initial.bcc)
  const [showCcBcc, setShowCcBcc] = useState(initial.cc.length > 0 || initial.bcc.length > 0)
  const [subject, setSubject] = useState(initial.subject)
  const [attachments, setAttachments] = useState<ComposeAttachmentInput[]>([])
  const [draftId, setDraftId] = useState<string | undefined>(initial.draftId)
  const [draftStatus, setDraftStatus] = useState<string>('')
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const inlineImgInputRef = useRef<HTMLInputElement | null>(null)

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      Link.configure({ openOnClick: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Image.configure({ inline: true, allowBase64: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder: '메일 내용을 입력하세요... (Ctrl+Enter로 즉시 발송)' })
    ],
    content: initial.html
  })

  const buildPayload = (): ComposePayload => ({
    draftId,
    accountId: currentAccount?.id ?? accountId,
    to,
    cc,
    bcc,
    subject: subject.trim() || '(제목 없음)',
    htmlBody: editor?.getHTML() || '',
    textBody: editor?.getText() || '',
    inReplyTo: initial.inReplyTo,
    references: initial.references,
    attachments
  })

  // Auto-save draft 2s after edits
  useEffect(() => {
    if (!currentAccount) return
    const hasContent =
      to.length > 0 || subject.trim().length > 0 || (editor?.getText().trim().length ?? 0) > 0
    if (!hasContent) return

    const timer = window.setTimeout(async () => {
      try {
        const savedId = await window.mailApi.saveDraft(buildPayload())
        setDraftId(savedId)
        setDraftStatus(`임시저장됨 · ${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`)
        mutations.invalidateMail()
      } catch {
        // ignore silent autosave failure
      }
    }, 2000)

    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to, cc, bcc, subject, attachments, editor?.state.doc])

  const dispatchNow = async (payload: ComposePayload) => {
    const res = await window.mailApi.sendMail(payload)
    if (res.ok) {
      pushToast('success', '메일을 성공적으로 발송했습니다.')
      mutations.invalidateMail()
    } else if (res.queuedOffline) {
      pushToast('info', res.error || '오프라인 대기열에 저장되었습니다.')
    } else {
      pushToast('error', `발송 실패: ${res.error || '알 수 없는 오류'}`)
    }
  }

  const handleSend = () => {
    if (to.length === 0 && cc.length === 0 && bcc.length === 0) {
      pushToast('error', '받는사람 이메일 주소를 한 명 이상 입력해 주세요.')
      return
    }

    const payload = buildPayload()
    const delaySec = settings.undoSendSeconds

    closeCompose()

    if (delaySec <= 0) {
      void dispatchNow(payload)
      return
    }

    const sendId = `send_${Date.now()}`
    let remaining = delaySec
    const intervalId = window.setInterval(() => {
      remaining -= 1
      tickPendingSend(sendId)
      if (remaining <= 0) {
        window.clearInterval(intervalId)
        removePendingSend(sendId)
        void dispatchNow(payload)
      }
    }, 1000)

    addPendingSend({
      id: sendId,
      payload,
      remainingSec: delaySec,
      totalSec: delaySec,
      timerId: intervalId
    })
  }

  const handlePickAttachments = async () => {
    const picked = await window.mailApi.pickAttachmentFiles()
    if (picked.length > 0) {
      setAttachments((prev) => [...prev, ...picked])
    }
  }

  const handleDropFiles = async (e: React.DragEvent) => {
    e.preventDefault()
    setIsDraggingFile(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length === 0) return

    const converted: ComposeAttachmentInput[] = []
    for (const file of files) {
      const fWithPath = file as File & { path?: string }
      if (fWithPath.path) {
        converted.push({
          filename: file.name,
          path: fWithPath.path,
          contentType: file.type || 'application/octet-stream',
          sizeBytes: file.size
        })
      } else {
        const b64 = await new Promise<string>((resolve) => {
          const reader = new FileReader()
          reader.onload = () => {
            const str = String(reader.result || '')
            resolve(str.split(',')[1] || '')
          }
          reader.readAsDataURL(file)
        })
        converted.push({
          filename: file.name,
          contentBase64: b64,
          contentType: file.type || 'application/octet-stream',
          sizeBytes: file.size
        })
      }
    }
    setAttachments((prev) => [...prev, ...converted])
  }

  const handleInlineImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !editor) return
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result || '')
      if (dataUrl) editor.chain().focus().setImage({ src: dataUrl }).run()
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const handleDiscard = () => {
    if (draftId) {
      mutations.deleteMessages.mutate({ ids: [draftId], permanent: true })
    }
    closeCompose()
  }

  const totalAttachmentBytes = attachments.reduce((sum, a) => sum + a.sizeBytes, 0)
  const over25Mb = totalAttachmentBytes > 25 * 1024 * 1024

  return (
    <div
      data-testid="compose-editor"
      className="relative flex flex-col h-full"
      style={{ backgroundColor: 'var(--bg-surface)' }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setIsDraggingFile(true)
        }
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={(e) => void handleDropFiles(e)}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault()
          handleSend()
        }
      }}
    >
      {/* Hidden input for inline image insertion */}
      <input
        ref={inlineImgInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleInlineImageFile}
      />

      {/* Top Compose Action Header */}
      <div
        className="flex items-center justify-between px-3 py-2 border-b shrink-0"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="flex items-center gap-2">
          <Button
            data-testid="compose-send-btn"
            appearance="primary"
            size="small"
            icon={<Send16Filled />}
            onClick={handleSend}
            style={{ fontWeight: 600, paddingInline: 14 }}
          >
            보내기
          </Button>
          {draftStatus && (
            <span className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
              {draftStatus}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {accounts.length > 1 && (
            <Dropdown
              size="small"
              value={currentAccount?.email ?? ''}
              selectedOptions={[accountId]}
              onOptionSelect={(_e, d) => {
                if (d.optionValue) setAccountId(d.optionValue)
              }}
              style={{ minWidth: 180 }}
            >
              {accounts.map((a) => (
                <Option key={a.id} value={a.id}>
                  {a.email}
                </Option>
              ))}
            </Dropdown>
          )}

          {session.inline && (
            <Tooltip content="전체 창으로 확장" relationship="label">
              <Button
                size="small"
                appearance="subtle"
                icon={<FullScreenMaximize16Regular />}
                onClick={() =>
                  openCompose({
                    ...session,
                    inline: false
                  })
                }
              />
            </Tooltip>
          )}

          <Tooltip content="작성 취소 / 초안 삭제" relationship="label">
            <Button
              data-testid="compose-discard-btn"
              size="small"
              appearance="subtle"
              icon={<Delete16Regular />}
              onClick={handleDiscard}
            >
              취소
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* Recipients + Subject */}
      <div className="shrink-0">
        <div className="relative">
          <RecipientInput
            label="받는사람"
            accountId={accountId}
            value={to}
            onChange={setTo}
            testId="compose-to-input"
          />
          {!showCcBcc && (
            <button
              type="button"
              onClick={() => setShowCcBcc(true)}
              className="absolute right-3 top-2 text-[12px] font-medium cursor-pointer hover:underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              참조 / 숨은참조
            </button>
          )}
        </div>

        {showCcBcc && (
          <>
            <RecipientInput label="참조" accountId={accountId} value={cc} onChange={setCc} />
            <RecipientInput label="숨은참조" accountId={accountId} value={bcc} onChange={setBcc} />
          </>
        )}

        <div
          className="flex items-center gap-2 px-3 py-2 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span
            className="w-16 shrink-0 text-[12px] font-medium select-none"
            style={{ color: 'var(--text-secondary)' }}
          >
            제목
          </span>
          <input
            data-testid="compose-subject-input"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="제목을 입력하세요"
            className="flex-1 bg-transparent border-0 outline-none text-[14px] font-medium selectable-text"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>
      </div>

      {/* TipTap Rich Text Formatting Toolbar */}
      <ComposeToolbar
        editor={editor}
        onPickAttachments={() => void handlePickAttachments()}
        onInsertInlineImage={() => inlineImgInputRef.current?.click()}
      />

      {/* Attachments Strip */}
      {attachments.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2 px-3 py-2 border-b text-[12px]"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-subtle)'
          }}
        >
          {attachments.map((att, idx) => (
            <span
              key={`${att.filename}-${idx}`}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            >
              <Attach16Regular />
              <span className="max-w-[180px] truncate">{att.filename}</span>
              <span style={{ color: 'var(--text-secondary)' }}>({formatFileSize(att.sizeBytes)})</span>
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                className="cursor-pointer flex items-center hover:opacity-70"
              >
                <Dismiss12Regular />
              </button>
            </span>
          ))}
          <span
            className="ml-auto text-[11.5px] font-medium"
            style={{ color: over25Mb ? 'var(--status-flag)' : 'var(--text-secondary)' }}
          >
            총 {formatFileSize(totalAttachmentBytes)} {over25Mb ? '⚠ 25MB 초과 주의' : ''}
          </span>
        </div>
      )}

      {/* TipTap Editor Surface */}
      <div className="flex-1 overflow-y-auto tiptap-editor">
        <EditorContent editor={editor} />
      </div>

      {/* Drag & Drop File Overlay */}
      {isDraggingFile && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center border-2 border-dashed rounded-md pointer-events-none"
          style={{
            backgroundColor: 'rgba(15, 108, 189, 0.12)',
            borderColor: 'var(--brand-primary)'
          }}
        >
          <div
            className="px-5 py-3 rounded-lg font-semibold text-[14px]"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--brand-primary)' }}
          >
            여기에 파일을 놓아 첨부하세요
          </div>
        </div>
      )}
    </div>
  )
}
