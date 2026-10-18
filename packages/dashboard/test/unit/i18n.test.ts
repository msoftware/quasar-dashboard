import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n'

type Tree = { [key: string]: string | Tree }

function keys(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`),
  )
}

describe('i18n (U-33)', () => {
  it('DE and EN have exactly the same keys', () => {
    const de = keys(messages.de as unknown as Tree).sort()
    const en = keys(messages.en as unknown as Tree).sort()
    expect(de).toEqual(en)
    expect(de.length).toBeGreaterThan(300)
  })

  it('all messages live below the qd namespace and are non-empty', () => {
    for (const locale of ['de', 'en'] as const) {
      expect(Object.keys(messages[locale])).toEqual(['qd'])
      for (const key of keys(messages[locale] as unknown as Tree)) {
        const value = key.split('.').reduce<unknown>((o, k) => (o as Tree)[k], messages[locale])
        expect(String(value).trim(), `${locale}:${key}`).not.toBe('')
      }
    }
  })

  it('placeholders match between languages', () => {
    const de = messages.de as unknown as Tree
    const en = messages.en as unknown as Tree
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',')
    for (const key of keys(en)) {
      const get = (t: Tree) => key.split('.').reduce<unknown>((o, k) => (o as Tree)[k], t) as string
      expect(placeholders(get(de)), key).toBe(placeholders(get(en)))
    }
  })
})
