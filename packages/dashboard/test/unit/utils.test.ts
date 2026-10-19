import { describe, expect, it, vi } from 'vitest'
import { csvFilename, timestamp, withBom } from '../../src/utils/csv'
import {
  dateFormatForGrain,
  formatCellNumber,
  formatDate,
  formatNumber,
  formatValue,
} from '../../src/utils/format'
import {
  bottomY,
  History,
  layoutKey,
  normalizePosition,
  nudgeItem,
  defaultSize,
} from '../../src/utils/grid'
import {
  categoricalColors,
  contrastText,
  interpolateColor,
  sequentialColors,
} from '../../src/utils/colors'
import { slugify } from '../../src/utils/slug'
import { nanoid, nativeFilterId } from '../../src/utils/id'
import { clone } from '../../src/utils/clone'
import { reactive } from 'vue'

describe('formatNumber', () => {
  it.each([
    [1234.5, ',.2f', 'en', '1,234.50'],
    [1234.5, ',.2f', 'de', '1.234,50'],
    [0.1234, '.1%', 'en', '12.3%'],
    [1234567, ',d', 'en', '1,234,567'],
    [1234.5, '€,.2f', 'de', '1.234,50 €'],
    [1234.5, '$,.2f', 'en', '$1,234.50'],
    [1234567, 'SMART_NUMBER', 'en', '1.2M'],
    [12.345, 'SMART_NUMBER', 'en', '12.35'],
    [0.01234, 'SMART_NUMBER', 'en', '0.0123'],
    [1500, '.3s', 'en', '1.5K'],
    [5, 'garbage', 'en', '5'],
  ])('%s with %s (%s) → %s', (value, spec, locale, expected) => {
    expect(formatNumber(value, spec, locale).replace(/[\u00a0\u202f]/g, ' ')).toBe(expected)
  })
  it('renders null/NaN as dash', () => {
    expect(formatNumber(null, ',d')).toBe('–')
    expect(formatNumber(Number.NaN, ',d')).toBe('–')
  })
})

describe('formatDate', () => {
  const t = Date.parse('2026-03-05T14:07:09Z')
  it('supports strftime-like tokens and smart_date', () => {
    expect(formatDate(t, '%Y-%m-%d %H:%M:%S')).toBe('2026-03-05 14:07:09')
    expect(formatDate(t, '%d.%m.%y')).toBe('05.03.26')
    expect(formatDate(t, '%b %Y', 'en')).toBe('Mar 2026')
    expect(formatDate(t, '%B', 'de')).toBe('März')
    expect(formatDate(t, 'smart_date')).toBe('2026-03-05 14:07')
    expect(formatDate(Date.parse('2026-03-05T00:00:00Z'), 'smart_date')).toBe('2026-03-05')
    expect(formatDate('2026-03-05T00:00:00Z', '%Y')).toBe('2026')
    expect(formatDate(null, '%Y')).toBe('–')
    expect(formatDate('not a date', '%Y')).toBe('not a date')
    expect(formatDate(t, '100%%')).toBe('100%')
  })
  it('chooses axis formats per grain and formats values by coltype', () => {
    expect(dateFormatForGrain('P1Y')).toBe('%Y')
    expect(dateFormatForGrain('P3M')).toBe('%b %Y')
    expect(dateFormatForGrain('P1W')).toBe('%Y-%m-%d')
    expect(dateFormatForGrain('PT1H')).toBe('%Y-%m-%d %H:%M')
    expect(dateFormatForGrain(null)).toBe('smart_date')
    expect(formatValue(t, 2, { dateFormat: '%Y' })).toBe('2026')
    expect(formatValue(1234, 0, { numberFormat: ',d' })).toBe('1,234')
    expect(formatValue(true, 3)).toBe('true')
    // NULL dimension values like in charts, a missing number as "–"
    expect(formatValue(null, 1)).toBe('∅')
    expect(formatValue(null, 0)).toBe('–')
    // SMART_NUMBER in table cells: full value, never "1.4M" next to "923,094.5"
    expect(formatValue(1440210.04, 0)).toBe('1,440,210.04')
    expect(formatValue(923094.5, 0, { numberFormat: 'SMART_NUMBER', locale: 'de' })).toBe(
      '923.094,5',
    )
    expect(formatCellNumber(0.5, '.1%')).toBe('50.0%')
  })
})

describe('csv helpers (FR-CSV-2)', () => {
  it('builds <slug>_<YYYYMMDD-HHmmss>.csv names', () => {
    const d = new Date(2026, 5, 30, 9, 5, 7)
    expect(timestamp(d)).toBe('20260630-090507')
    expect(csvFilename('Umsatz nach Region (€)', d)).toBe('umsatz-nach-region_20260630-090507.csv')
    expect(csvFilename('!!!', d)).toBe('export_20260630-090507.csv')
  })
  it('prepends a UTF-8 BOM exactly once', async () => {
    const withB = await withBom(new Blob(['a,b\r\n']))
    const bytes = new Uint8Array(await withB.arrayBuffer())
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const again = await withBom(withB)
    expect(again.size).toBe(withB.size)
  })
})

describe('grid helpers', () => {
  it('normalizes positions: orphans, duplicates, missing layout, clamping (FR-PER-3)', () => {
    const warn = vi.fn()
    const pos = normalizePosition(
      {
        version: 1,
        columns: 12,
        rowHeight: 50,
        items: [
          { id: 'a', type: 'markdown', markdown: '' },
          { id: 'a', type: 'markdown', markdown: 'dup' },
          { id: 'b', type: 'chart', chartId: 1 },
        ],
        layout: [
          { i: 'a', x: 11, y: -1, w: 4, h: 1 },
          { i: 'a', x: 0, y: 0, w: 2, h: 2 },
          { i: 'ghost', x: 0, y: 0, w: 2, h: 2 },
        ],
      },
      warn,
    )
    expect(pos.items.map((i) => i.id)).toEqual(['a', 'b'])
    expect(pos.layout).toEqual([
      { i: 'a', x: 8, y: 0, w: 4, h: 2, minW: 2, minH: 2 },
      { i: 'b', x: 0, y: 2, w: 6, h: 8, minW: 2, minH: 2 },
    ])
    expect(warn).toHaveBeenCalledTimes(4)
    expect(normalizePosition(null, warn).items).toEqual([])
  })

  it('nudges, computes keys and bottoms, default sizes', () => {
    const layout = [
      { i: 'a', x: 0, y: 0, w: 4, h: 4 },
      { i: 'b', x: 4, y: 0, w: 4, h: 6 },
    ]
    expect(bottomY(layout)).toBe(6)
    expect(nudgeItem(layout, 'a', { dx: -1, dy: 2 })[0]).toMatchObject({ x: 0, y: 2 })
    expect(nudgeItem(layout, 'a', { dw: 20 })[0]).toMatchObject({ w: 12, x: 0 })
    expect(layoutKey(layout)).toBe(layoutKey([...layout].reverse()))
    expect(defaultSize('chart', 'big_number')).toEqual({ w: 3, h: 4 })
    expect(defaultSize('chart', 'bar')).toEqual({ w: 6, h: 8 })
    expect(defaultSize('markdown')).toEqual({ w: 4, h: 4 })
  })

  it('History is bounded and supports undo/redo', () => {
    const h = new History<number>(3)
    for (const n of [1, 2, 3, 4]) h.push(n)
    expect(h.size).toBe(3)
    expect(h.undo(5)).toBe(4)
    expect(h.canRedo).toBe(true)
    expect(h.redo(4)).toBe(5)
    h.push(9)
    expect(h.canRedo).toBe(false)
    h.clear()
    expect(h.undo(1)).toBeNull()
    expect(h.redo(1)).toBeNull()
  })
})

describe('misc utils', () => {
  it('colors, slug, ids and clone', () => {
    expect(categoricalColors('qdVivid')[0]).toBe('#0057ff')
    expect(categoricalColors('unknown')).toEqual(categoricalColors('qdDefault'))
    expect(sequentialColors('reds')).toHaveLength(5)
    expect(interpolateColor(['#000000', '#ffffff'], 0.5)).toBe('#808080')
    expect(interpolateColor(['#000000', '#ffffff'], 2)).toBe('#ffffff')
    expect(contrastText('#08519c')).toBe('#ffffff')
    expect(contrastText('#eff3ff')).toBe('#000000')
    expect(slugify('  Sales Übersicht – 2026!  ')).toBe('sales-ubersicht-2026')
    expect(nanoid(12)).toMatch(/^[0-9a-zA-Z]{12}$/)
    expect(nativeFilterId()).toMatch(/^NATIVE_FILTER-[0-9a-zA-Z]{10}$/)
    const r = reactive({ a: [{ b: 1 }] })
    const c = clone(r)
    expect(c).toEqual({ a: [{ b: 1 }] })
    expect(c.a).not.toBe(r.a)
    expect(clone(null)).toBeNull()
  })
})
