/** `"Umsatz Übersicht 2026!"` → `"umsatz-ubersicht-2026"` */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 255)
}

export const SLUG_PATTERN = /^[a-z0-9-]{1,255}$/
