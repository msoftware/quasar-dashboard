import MarkdownIt from 'markdown-it'
import DOMPurify, { type DOMPurify as DOMPurifyInstance } from 'dompurify'

const md = new MarkdownIt({ html: false, linkify: true, breaks: true })

const purifiers = new WeakMap<object, DOMPurifyInstance>()

/** One configured DOMPurify instance per window (the hook forces safe external links). */
function purifier(win?: Window & typeof globalThis): DOMPurifyInstance {
  const w = win ?? (typeof window === 'undefined' ? undefined : window)
  if (!w) throw new Error('renderMarkdown requires a DOM (window)')
  let p = purifiers.get(w)
  if (!p) {
    p = DOMPurify(w)
    p.addHook('afterSanitizeAttributes', (node) => {
      if (node.tagName === 'A' && node.hasAttribute('href')) {
        node.setAttribute('target', '_blank')
        node.setAttribute('rel', 'noopener noreferrer')
      }
    })
    purifiers.set(w, p)
  }
  return p
}

/**
 * Renders untrusted markdown to safe HTML: markdown-it (`html: false`) followed by **always**
 * `DOMPurify.sanitize(html, { USE_PROFILES: { html: true } })`. Links open in a new tab with
 * `rel="noopener noreferrer"`.
 */
export function renderMarkdown(source: string, win?: Window & typeof globalThis): string {
  const html = md.render(source ?? '')
  return purifier(win).sanitize(html, { USE_PROFILES: { html: true } })
}
