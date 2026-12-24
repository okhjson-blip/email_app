import DOMPurify from 'dompurify'

export interface SanitizeHtmlOptions {
  allowExternalImages: boolean
  inlineCidMap?: Record<string, string>
}

export interface SanitizeHtmlResult {
  html: string
  blockedImageCount: number
}

const ALLOWED_LINK_PROTOCOLS = /^(https?:|mailto:)/i

const PLACEHOLDER_IMG_SVG =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#8a8886" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>'
  )

export function isSafeExternalUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:'
  } catch {
    return false
  }
}

interface MinimalElement {
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
}

interface MinimalContainer {
  innerHTML: string
  querySelectorAll(selector: string): { forEach(cb: (el: MinimalElement) => void): void }
}

interface MinimalDocument {
  createElement(tag: string): MinimalContainer
}

export function sanitizeEmailHtml(
  rawHtml: string,
  options: SanitizeHtmlOptions,
  purifierWindow?: Parameters<typeof DOMPurify>[0]
): SanitizeHtmlResult {
  const purify = purifierWindow ? DOMPurify(purifierWindow) : DOMPurify
  const win = (purifierWindow ?? (globalThis as { window?: { document?: MinimalDocument } }).window) as
    | { document?: MinimalDocument }
    | undefined
  const doc = win?.document

  const clean = purify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'applet', 'form', 'base', 'meta', 'link'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'formaction', 'srcdoc'],
    ALLOW_UNKNOWN_PROTOCOLS: false,
    RETURN_TRUSTED_TYPE: false
  })

  if (!doc) {
    return { html: clean, blockedImageCount: 0 }
  }

  const container = doc.createElement('div')
  container.innerHTML = clean

  let blockedImageCount = 0
  const cidMap = options.inlineCidMap ?? {}

  // 1. Process <img> tags (resolve cid: and block external images if configured)
  const images = container.querySelectorAll('img')
  images.forEach((img: MinimalElement) => {
    const src = (img.getAttribute('src') || '').trim()
    if (!src) return

    if (src.toLowerCase().startsWith('cid:')) {
      const cidKey = src.slice(4).replace(/^<|>$/g, '')
      if (cidMap[cidKey]) {
        img.setAttribute('src', cidMap[cidKey])
      } else {
        img.setAttribute('src', PLACEHOLDER_IMG_SVG)
      }
      return
    }

    if (/^https?:/i.test(src) || src.startsWith('//')) {
      if (!options.allowExternalImages) {
        blockedImageCount++
        img.removeAttribute('src')
        img.removeAttribute('srcset')
        img.setAttribute('data-blocked-img', 'true')
        const existingStyle = img.getAttribute('style') || ''
        img.setAttribute(
          'style',
          `${existingStyle};display:inline-block;min-width:28px;min-height:28px;background:#f3f2f1;border:1px dashed #c8c6c4;border-radius:6px;padding:4px;`
        )
        if (!img.getAttribute('alt')) {
          img.setAttribute('alt', '차단된 외부 이미지')
        }
      }
    } else if (!src.toLowerCase().startsWith('data:image/')) {
      img.removeAttribute('src')
    }
  })

  // 2. Strip external CSS background url(http...) when blocking external images
  if (!options.allowExternalImages) {
    const styledNodes = container.querySelectorAll('[style]')
    styledNodes.forEach((el: MinimalElement) => {
      const style = el.getAttribute('style') || ''
      if (/url\(\s*['"]?https?:/i.test(style)) {
        blockedImageCount++
        el.setAttribute('style', style.replace(/url\(\s*['"]?https?:[^)]+\)/gi, 'none'))
      }
    })
  }

  // 3. Enforce strict link allowlist
  const links = container.querySelectorAll('a')
  links.forEach((a: MinimalElement) => {
    const href = (a.getAttribute('href') || '').trim()
    if (!href || !ALLOWED_LINK_PROTOCOLS.test(href)) {
      a.removeAttribute('href')
    } else {
      a.setAttribute('target', '_blank')
      a.setAttribute('rel', 'noopener noreferrer')
    }
  })

  return {
    html: container.innerHTML,
    blockedImageCount
  }
}
