// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { renderMarkdown } from '../../src/utils/markdown'

describe('renderMarkdown (U-32, FR-MD-2)', () => {
  it('renders markdown with breaks and linkify', () => {
    const html = renderMarkdown('# Title\n\nline 1\nline 2 https://example.com')
    expect(html).toContain('<h1>Title</h1>')
    expect(html).toContain('line 1<br>')
    expect(html).toContain(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer">https://example.com</a>',
    )
  })

  it('neutralizes HTML and javascript: links', () => {
    const html = renderMarkdown(
      '<img src=x onerror=alert(1)>\n\n[x](javascript:alert(1))\n\n<script>alert(1)</script>',
    )
    const doc = new DOMParser().parseFromString(html, 'text/html')
    expect(doc.querySelectorAll('img, script')).toHaveLength(0)
    // the raw HTML is only shown as escaped text, never as an element/attribute
    expect(
      [...doc.querySelectorAll('*')].some((el) =>
        [...el.attributes].some((a) => a.name.startsWith('on')),
      ),
    ).toBe(false)
    expect(html).not.toMatch(/<img/i)
    expect(html).not.toMatch(/href\s*=\s*["']?\s*javascript:/i)
    expect(
      [...doc.querySelectorAll('a')].every(
        (a) => !a.getAttribute('href')?.startsWith('javascript:'),
      ),
    ).toBe(true)
    expect(doc.body.textContent).toContain('<img src=x onerror=alert(1)>')
  })

  it('forces safe link attributes on all links', () => {
    const html = renderMarkdown('[docs](https://quasar.dev "Quasar")')
    const a = new DOMParser().parseFromString(html, 'text/html').querySelector('a')!
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    expect(a.getAttribute('title')).toBe('Quasar')
  })

  it('strips data: and vbscript: URLs', () => {
    const html = renderMarkdown('[a](data:text/html;base64,PHNjcmlwdD4=) [b](vbscript:msgbox(1))')
    expect(html).not.toMatch(/href="(data|vbscript):/i)
  })
})
