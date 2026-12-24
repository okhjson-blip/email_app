import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@fluentui/react-components'
import { Shield20Regular } from '@fluentui/react-icons'
import { sanitizeEmailHtml } from '@shared/htmlSanitizer'

interface SafeHtmlViewerProps {
  html: string
  inlineCidMap: Record<string, string>
  senderEmail: string
  blockExternalImages: boolean
  isSenderTrusted: boolean
  darkMode: boolean
  forceLightCanvas: boolean
  onTrustSender: (email: string) => void
}

export const SafeHtmlViewer: React.FC<SafeHtmlViewerProps> = ({
  html,
  inlineCidMap,
  senderEmail,
  blockExternalImages,
  isSenderTrusted,
  darkMode,
  forceLightCanvas,
  onTrustSender
}) => {
  const [allowOnce, setAllowOnce] = useState(false)
  const [frameHeight, setFrameHeight] = useState(180)
  const [hoveredUrl, setHoveredUrl] = useState<string | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  const allowExternalImages = !blockExternalImages || isSenderTrusted || allowOnce

  const sanitized = useMemo(
    () =>
      sanitizeEmailHtml(html, {
        allowExternalImages,
        inlineCidMap
      }),
    [html, allowExternalImages, inlineCidMap]
  )

  const useDarkIframeStyle = darkMode && !forceLightCanvas

  // Keep srcDoc independent of theme toggles so dark/light switching is instant with zero iframe flash
  const srcDoc = useMemo(() => {
    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; img-src data: blob: ${allowExternalImages ? 'https: http:' : ''}; style-src 'unsafe-inline'; font-src data:;" />
<style>
  :root {
    --mail-bg: #FFFFFF;
    --mail-fg: #242424;
    --mail-link: #0F6CBD;
  }
  html, body {
    margin: 0;
    padding: 4px 2px 12px 2px;
    background: var(--mail-bg);
    color: var(--mail-fg);
    font-family: 'Segoe UI Variable', 'Segoe UI', 'Pretendard', 'Malgun Gothic', sans-serif;
    font-size: 14px;
    line-height: 1.65;
    word-break: break-word;
    overflow-wrap: anywhere;
    overflow-x: auto;
    transition: background-color 120ms ease, color 120ms ease;
  }
  a { color: var(--mail-link); }
  img { max-width: 100%; height: auto; }
  blockquote {
    border-left: 3px solid var(--mail-link);
    margin: 8px 0;
    padding-left: 12px;
    opacity: 0.85;
  }
  pre, code {
    font-family: 'Cascadia Code', Consolas, monospace;
    font-size: 12.5px;
  }
  table { max-width: 100%; }
</style>
</head>
<body>${sanitized.html}</body>
</html>`
  }, [sanitized.html, allowExternalImages])

  const applyThemeToIframe = (doc: Document | null) => {
    if (!doc) return
    const root = doc.documentElement
    root.style.setProperty('--mail-bg', useDarkIframeStyle ? '#292929' : '#FFFFFF')
    root.style.setProperty('--mail-fg', useDarkIframeStyle ? '#F0F0F0' : '#242424')
    root.style.setProperty('--mail-link', useDarkIframeStyle ? '#62ABF5' : '#0F6CBD')
  }

  useEffect(() => {
    applyThemeToIframe(iframeRef.current?.contentDocument ?? null)
  }, [useDarkIframeStyle])

  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return

    const wireDocument = () => {
      const doc = iframe.contentDocument
      if (!doc || !doc.body) return

      applyThemeToIframe(doc)

      const updateHeight = () => {
        const h = Math.max(60, doc.documentElement.scrollHeight, doc.body.scrollHeight)
        setFrameHeight(h + 8)
      }

      updateHeight()

      // Intercept clicks on links & open safely via Electron main shell allowlist
      const handleClick = (e: MouseEvent) => {
        const target = e.target as HTMLElement | null
        const anchor = target?.closest('a')
        if (anchor) {
          const href = anchor.getAttribute('href')
          e.preventDefault()
          if (href) {
            void window.mailApi.openExternalUrl(href)
          }
        }
      }

      const handleMouseOver = (e: MouseEvent) => {
        const target = e.target as HTMLElement | null
        const anchor = target?.closest('a')
        setHoveredUrl(anchor?.getAttribute('href') ?? null)
      }

      const handleMouseOut = (e: MouseEvent) => {
        const target = e.target as HTMLElement | null
        if (target?.closest('a')) setHoveredUrl(null)
      }

      doc.addEventListener('click', handleClick)
      doc.addEventListener('mouseover', handleMouseOver)
      doc.addEventListener('mouseout', handleMouseOut)

      const ro = new ResizeObserver(updateHeight)
      ro.observe(doc.body)

      const imgs = Array.from(doc.querySelectorAll('img'))
      imgs.forEach((img) => img.addEventListener('load', updateHeight))

      return () => {
        ro.disconnect()
        doc.removeEventListener('click', handleClick)
        doc.removeEventListener('mouseover', handleMouseOver)
        doc.removeEventListener('mouseout', handleMouseOut)
      }
    }

    let cleanup: (() => void) | undefined
    const onLoad = () => {
      cleanup?.()
      cleanup = wireDocument()
    }

    iframe.addEventListener('load', onLoad)
    return () => {
      iframe.removeEventListener('load', onLoad)
      cleanup?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [srcDoc])

  return (
    <div className="relative flex flex-col gap-2">
      {sanitized.blockedImageCount > 0 && !allowExternalImages && (
        <div
          data-testid="external-image-banner"
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md border text-[12px]"
          style={{
            backgroundColor: 'var(--brand-subtle)',
            borderColor: 'var(--brand-primary)',
            color: 'var(--text-primary)'
          }}
        >
          <div className="flex items-center gap-2">
            <Shield20Regular style={{ color: 'var(--brand-primary)', flexShrink: 0 }} />
            <span>
              개인정보 보호를 위해 외부 이미지 {sanitized.blockedImageCount}개가 차단되었습니다.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="small"
              appearance="primary"
              data-testid="allow-external-images-btn"
              onClick={() => setAllowOnce(true)}
            >
              이미지 표시
            </Button>
            {senderEmail && (
              <Button
                size="small"
                appearance="subtle"
                onClick={() => {
                  onTrustSender(senderEmail)
                  setAllowOnce(true)
                }}
              >
                이 발신자 항상 허용
              </Button>
            )}
          </div>
        </div>
      )}

      <div
        className="rounded-md overflow-hidden transition-colors"
        style={{
          backgroundColor: useDarkIframeStyle ? '#292929' : '#FFFFFF',
          padding: forceLightCanvas && darkMode ? 12 : 0
        }}
      >
        <iframe
          ref={iframeRef}
          title="이메일 본문"
          sandbox="allow-same-origin"
          srcDoc={srcDoc}
          style={{
            width: '100%',
            height: `${frameHeight}px`,
            border: 'none',
            display: 'block'
          }}
        />
      </div>

      {/* Anti-phishing hover URL bar */}
      {hoveredUrl && (
        <div
          className="text-[11px] px-2.5 py-1 rounded border truncate max-w-full"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)'
          }}
        >
          링크 대상: {hoveredUrl}
        </div>
      )}
    </div>
  )
}
