import React, { useEffect, useRef, useState } from 'react'
import { Dismiss12Regular } from '@fluentui/react-icons'
import type { ContactSuggestion, EmailAddress } from '@shared/types'

interface RecipientInputProps {
  label: string
  accountId: string
  value: EmailAddress[]
  onChange: (next: EmailAddress[]) => void
  placeholder?: string
  testId?: string
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function parseEmailToken(raw: string): EmailAddress | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const angle = trimmed.match(/^"?([^"<]+)"?\s*<([^>]+)>$/)
  if (angle) {
    return { name: angle[1].trim(), address: angle[2].trim() }
  }
  return { name: trimmed, address: trimmed }
}

export const RecipientInput: React.FC<RecipientInputProps> = ({
  label,
  accountId,
  value,
  onChange,
  placeholder = '이메일 주소 입력 후 Enter',
  testId
}) => {
  const [text, setText] = useState('')
  const [suggestions, setSuggestions] = useState<ContactSuggestion[]>([])
  const [activeIdx, setActiveIdx] = useState(0)
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!focused || text.trim().length === 0) {
      setSuggestions([])
      return
    }
    let cancelled = false
    void window.mailApi.suggestContacts(text.trim(), accountId).then((res) => {
      if (cancelled) return
      const existingSet = new Set(value.map((v) => v.address.toLowerCase()))
      setSuggestions(res.filter((c) => !existingSet.has(c.address.toLowerCase())))
      setActiveIdx(0)
    })
    return () => {
      cancelled = true
    }
  }, [text, focused, accountId, value])

  const commitTokens = (raw: string) => {
    const parts = raw.split(/[,;\n]+/).map((p) => p.trim()).filter(Boolean)
    if (parts.length === 0) return
    const next = [...value]
    for (const part of parts) {
      const parsed = parseEmailToken(part)
      if (!parsed) continue
      if (!next.some((e) => e.address.toLowerCase() === parsed.address.toLowerCase())) {
        next.push(parsed)
      }
    }
    onChange(next)
    setText('')
    setSuggestions([])
  }

  const removeAt = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx))
  }

  return (
    <div
      className="relative flex items-start gap-2 px-3 py-1.5 border-b text-[13px]"
      style={{ borderColor: 'var(--border-subtle)' }}
      onClick={() => inputRef.current?.focus()}
    >
      <span
        className="w-16 shrink-0 pt-1 text-[12px] font-medium select-none"
        style={{ color: 'var(--text-secondary)' }}
      >
        {label}
      </span>

      <div className="flex-1 flex flex-wrap items-center gap-1.5 min-w-0">
        {value.map((item, idx) => {
          const valid = EMAIL_REGEX.test(item.address)
          return (
            <span
              key={`${item.address}-${idx}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] border"
              style={{
                backgroundColor: valid ? 'var(--brand-subtle)' : 'rgba(209,52,56,0.12)',
                borderColor: valid ? 'var(--brand-primary)' : 'var(--status-flag)',
                color: valid ? 'var(--text-primary)' : 'var(--status-flag)'
              }}
              title={valid ? item.address : '올바른 이메일 형식이 아닙니다'}
            >
              <span>{item.name && item.name !== item.address ? `${item.name} <${item.address}>` : item.address}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  removeAt(idx)
                }}
                className="cursor-pointer flex items-center hover:opacity-70"
              >
                <Dismiss12Regular />
              </button>
            </span>
          )
        })}

        <input
          ref={inputRef}
          data-testid={testId}
          type="text"
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            window.setTimeout(() => {
              if (text.trim()) commitTokens(text)
              setFocused(false)
            }, 150)
          }}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text')
            if (/[,;\n]/.test(pasted)) {
              e.preventDefault()
              commitTokens(pasted)
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && suggestions.length > 0) {
              e.preventDefault()
              setActiveIdx((i) => (i + 1) % suggestions.length)
            } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
              e.preventDefault()
              setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length)
            } else if (e.key === 'Enter' || e.key === ',' || e.key === ';' || e.key === 'Tab') {
              if (suggestions.length > 0 && (e.key === 'Enter' || e.key === 'Tab')) {
                e.preventDefault()
                const pick = suggestions[activeIdx]
                if (pick) {
                  onChange([...value, { name: pick.name, address: pick.address }])
                  setText('')
                  setSuggestions([])
                }
              } else if (text.trim()) {
                e.preventDefault()
                commitTokens(text)
              }
            } else if (e.key === 'Backspace' && text === '' && value.length > 0) {
              removeAt(value.length - 1)
            }
          }}
          placeholder={value.length === 0 ? placeholder : ''}
          className="flex-1 min-w-[140px] bg-transparent border-0 outline-none py-0.5 text-[13px] selectable-text"
          style={{ color: 'var(--text-primary)' }}
        />
      </div>

      {/* Contact Autocomplete Dropdown */}
      {focused && suggestions.length > 0 && (
        <div
          className="absolute left-20 top-full mt-0.5 z-50 w-[320px] rounded-md border overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-popover)'
          }}
        >
          {suggestions.map((c, idx) => (
            <button
              key={c.address}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                onChange([...value, { name: c.name, address: c.address }])
                setText('')
                setSuggestions([])
              }}
              className="w-full text-left px-3 py-2 flex flex-col cursor-pointer transition-colors"
              style={{
                backgroundColor: idx === activeIdx ? 'var(--bg-selected)' : 'transparent'
              }}
            >
              <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                {c.name}
              </span>
              <span className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                {c.address}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
