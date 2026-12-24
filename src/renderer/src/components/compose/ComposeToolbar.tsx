import React from 'react'
import type { Editor } from '@tiptap/react'
import { Button, Divider, Tooltip } from '@fluentui/react-components'
import {
  Attach16Regular,
  Code16Regular,
  Image16Regular,
  Link16Regular,
  Table16Regular,
  TextAlignCenter16Regular,
  TextAlignLeft16Regular,
  TextAlignRight16Regular,
  TextBold16Regular,
  TextBulletListLtr16Regular,
  TextItalic16Regular,
  TextNumberListLtr16Regular,
  TextQuote16Regular,
  TextStrikethrough16Regular,
  TextUnderline16Regular
} from '@fluentui/react-icons'

interface ComposeToolbarProps {
  editor: Editor | null
  onPickAttachments: () => void
  onInsertInlineImage: () => void
}

const TEXT_COLORS = ['#242424', '#0F6CBD', '#D13438', '#107C10', '#CA5010', '#8764B8']

export const ComposeToolbar: React.FC<ComposeToolbarProps> = ({
  editor,
  onPickAttachments,
  onInsertInlineImage
}) => {
  if (!editor) return null

  const setLink = () => {
    const prev = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('연결할 URL을 입력하세요 (https://...)', prev || 'https://')
    if (url === null) return
    if (url.trim() === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run()
  }

  return (
    <div
      className="flex flex-wrap items-center gap-0.5 px-2.5 py-1.5 border-b"
      style={{
        backgroundColor: 'var(--bg-surface-alt)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      <Tooltip content="굵게 (Ctrl+B)" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive('bold') ? 'secondary' : 'subtle'}
          icon={<TextBold16Regular />}
          onClick={() => editor.chain().focus().toggleBold().run()}
        />
      </Tooltip>
      <Tooltip content="기울임 (Ctrl+I)" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive('italic') ? 'secondary' : 'subtle'}
          icon={<TextItalic16Regular />}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        />
      </Tooltip>
      <Tooltip content="밑줄 (Ctrl+U)" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive('underline') ? 'secondary' : 'subtle'}
          icon={<TextUnderline16Regular />}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        />
      </Tooltip>
      <Tooltip content="취소선" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive('strike') ? 'secondary' : 'subtle'}
          icon={<TextStrikethrough16Regular />}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        />
      </Tooltip>

      <Divider vertical style={{ height: 18, marginInline: 4 }} />

      {/* Color swatches */}
      <div className="flex items-center gap-1 px-1">
        {TEXT_COLORS.map((hex) => (
          <button
            key={hex}
            type="button"
            title={`글자 색상 ${hex}`}
            onClick={() => editor.chain().focus().setColor(hex).run()}
            className="w-3.5 h-3.5 rounded-full cursor-pointer border"
            style={{ backgroundColor: hex, borderColor: 'var(--border-strong)' }}
          />
        ))}
      </div>

      <Divider vertical style={{ height: 18, marginInline: 4 }} />

      <Tooltip content="글머리 기호 목록" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive('bulletList') ? 'secondary' : 'subtle'}
          icon={<TextBulletListLtr16Regular />}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        />
      </Tooltip>
      <Tooltip content="번호 매기기 목록" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive('orderedList') ? 'secondary' : 'subtle'}
          icon={<TextNumberListLtr16Regular />}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        />
      </Tooltip>
      <Tooltip content="인용구" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive('blockquote') ? 'secondary' : 'subtle'}
          icon={<TextQuote16Regular />}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        />
      </Tooltip>
      <Tooltip content="코드 블록" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive('codeBlock') ? 'secondary' : 'subtle'}
          icon={<Code16Regular />}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        />
      </Tooltip>

      <Divider vertical style={{ height: 18, marginInline: 4 }} />

      <Tooltip content="왼쪽 정렬" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive({ textAlign: 'left' }) ? 'secondary' : 'subtle'}
          icon={<TextAlignLeft16Regular />}
          onClick={() => editor.chain().focus().setTextAlign('left').run()}
        />
      </Tooltip>
      <Tooltip content="가운데 정렬" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive({ textAlign: 'center' }) ? 'secondary' : 'subtle'}
          icon={<TextAlignCenter16Regular />}
          onClick={() => editor.chain().focus().setTextAlign('center').run()}
        />
      </Tooltip>
      <Tooltip content="오른쪽 정렬" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive({ textAlign: 'right' }) ? 'secondary' : 'subtle'}
          icon={<TextAlignRight16Regular />}
          onClick={() => editor.chain().focus().setTextAlign('right').run()}
        />
      </Tooltip>

      <Divider vertical style={{ height: 18, marginInline: 4 }} />

      <Tooltip content="링크 삽입" relationship="label">
        <Button
          size="small"
          appearance={editor.isActive('link') ? 'secondary' : 'subtle'}
          icon={<Link16Regular />}
          onClick={setLink}
        />
      </Tooltip>
      <Tooltip content="표 삽입 (3×3)" relationship="label">
        <Button
          size="small"
          appearance="subtle"
          icon={<Table16Regular />}
          onClick={() =>
            editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
          }
        />
      </Tooltip>
      <Tooltip content="인라인 이미지 삽입" relationship="label">
        <Button
          size="small"
          appearance="subtle"
          icon={<Image16Regular />}
          onClick={onInsertInlineImage}
        />
      </Tooltip>
      <Tooltip content="파일 첨부" relationship="label">
        <Button
          size="small"
          appearance="subtle"
          icon={<Attach16Regular />}
          onClick={onPickAttachments}
        >
          첨부
        </Button>
      </Tooltip>
    </div>
  )
}
