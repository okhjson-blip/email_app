import { describe, expect, it } from 'vitest'
import { JSDOM } from 'jsdom'
import type DOMPurify from 'dompurify'
import { isSafeExternalUrl, sanitizeEmailHtml } from '../../src/shared/htmlSanitizer'

describe('htmlSanitizer', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>')
  const win = dom.window as unknown as Parameters<typeof DOMPurify>[0]

  it('strips scripts, inline event handlers, and javascript: links', () => {
    const malicious = `
      <div>
        <script>alert('xss')</script>
        <img src="data:image/png;base64,AAAA" onerror="alert(1)" />
        <a href="javascript:alert(2)">Bad Link</a>
        <a href="https://fluent2.microsoft.design">Good Link</a>
      </div>
    `
    const res = sanitizeEmailHtml(malicious, { allowExternalImages: false }, win)
    expect(res.html).not.toContain('<script')
    expect(res.html).not.toContain('onerror')
    expect(res.html).not.toContain('javascript:')
    expect(res.html).toContain('href="https://fluent2.microsoft.design"')
    expect(res.html).toContain('rel="noopener noreferrer"')
  })

  it('blocks external images by default and allows them when enabled', () => {
    const newsletter = `<p>Hello</p><img src="https://tracker.example/pixel.png" /><img src="cid:logo1" />`

    const blocked = sanitizeEmailHtml(
      newsletter,
      {
        allowExternalImages: false,
        inlineCidMap: { logo1: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }
      },
      win
    )
    expect(blocked.blockedImageCount).toBe(1)
    expect(blocked.html).not.toContain('https://tracker.example/pixel.png')
    expect(blocked.html).toContain('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')

    const allowed = sanitizeEmailHtml(newsletter, { allowExternalImages: true }, win)
    expect(allowed.blockedImageCount).toBe(0)
    expect(allowed.html).toContain('https://tracker.example/pixel.png')
  })

  it('validates safe external URLs strictly', () => {
    expect(isSafeExternalUrl('https://example.com')).toBe(true)
    expect(isSafeExternalUrl('http://intranet.local/doc')).toBe(true)
    expect(isSafeExternalUrl('mailto:user@example.com')).toBe(true)
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeExternalUrl('file:///C:/Windows/System32/cmd.exe')).toBe(false)
  })
})
