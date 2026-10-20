import type { DashboardItem, DashboardPosition, GridLayoutItem } from '../types/domain'
import type { VizType } from '../types/viz'

/** FR-DB-2 default sizes. */
export const DEFAULT_ITEM_SIZES = {
  chart: { w: 6, h: 8 },
  big_number: { w: 3, h: 4 },
  markdown: { w: 4, h: 4 },
} as const
export const MIN_W = 2
export const MIN_H = 2
export const GRID_COLUMNS = 12
export const ROW_HEIGHT = 50
export const GRID_MARGIN = 8

export function defaultSize(
  kind: 'chart' | 'markdown',
  vizType?: VizType | null,
): { w: number; h: number } {
  if (kind === 'markdown') return { ...DEFAULT_ITEM_SIZES.markdown }
  return vizType === 'big_number'
    ? { ...DEFAULT_ITEM_SIZES.big_number }
    : { ...DEFAULT_ITEM_SIZES.chart }
}

export function emptyPosition(): DashboardPosition {
  return { version: 1, columns: GRID_COLUMNS, rowHeight: ROW_HEIGHT, items: [], layout: [] }
}

/** First free row below all items. */
export function bottomY(layout: GridLayoutItem[]): number {
  return layout.reduce((max, l) => Math.max(max, l.y + l.h), 0)
}

function clampItem(l: GridLayoutItem, columns: number): GridLayoutItem {
  const minW = l.minW ?? MIN_W
  const minH = l.minH ?? MIN_H
  const w = Math.min(columns, Math.max(minW, Math.round(l.w)))
  const h = Math.max(minH, Math.round(l.h))
  const x = Math.min(Math.max(0, Math.round(l.x)), columns - w)
  const y = Math.max(0, Math.round(l.y))
  return { ...l, x, y, w, h, minW, minH }
}

/**
 * Validates a position on load (FR-PER-3): orphaned layout entries (no item) and duplicates are
 * removed, items without layout get one at the bottom, sizes are clamped to the grid.
 * Problems are reported via `warn`.
 */
export function normalizePosition(
  position: DashboardPosition | null | undefined,
  warn: (message: string) => void = (m) => console.warn(`[@jentsch/quasar-dashboard] ${m}`),
): DashboardPosition {
  if (!position || !Array.isArray(position.items) || !Array.isArray(position.layout)) {
    if (position) warn('Invalid position_json – using an empty layout')
    return emptyPosition()
  }
  const columns = position.columns === 24 ? 24 : GRID_COLUMNS
  const itemIds = new Set<string>()
  const items: DashboardItem[] = []
  for (const item of position.items) {
    if (!item || typeof item.id !== 'string' || itemIds.has(item.id)) {
      warn(`Dropping invalid or duplicate dashboard item ${JSON.stringify(item?.id)}`)
      continue
    }
    itemIds.add(item.id)
    items.push(item)
  }
  const seen = new Set<string>()
  const layout: GridLayoutItem[] = []
  for (const l of position.layout) {
    if (!l || !itemIds.has(l.i) || seen.has(l.i)) {
      warn(`Removing orphaned layout entry "${String(l?.i)}"`)
      continue
    }
    seen.add(l.i)
    layout.push(clampItem(l, columns))
  }
  for (const item of items) {
    if (seen.has(item.id)) continue
    warn(`Item "${item.id}" has no layout entry – placing it at the bottom`)
    const size = defaultSize(item.type)
    layout.push({ i: item.id, x: 0, y: bottomY(layout), ...size, minW: MIN_W, minH: MIN_H })
  }
  return {
    version: 1,
    columns,
    rowHeight:
      typeof position.rowHeight === 'number' && position.rowHeight > 0
        ? position.rowHeight
        : ROW_HEIGHT,
    items,
    layout,
  }
}

/** Keyboard move/resize (a11y): returns a new layout with the item shifted by (dx, dy) or resized by (dw, dh). */
export function nudgeItem(
  layout: GridLayoutItem[],
  id: string,
  delta: { dx?: number; dy?: number; dw?: number; dh?: number },
  columns = GRID_COLUMNS,
): GridLayoutItem[] {
  return layout.map((l) => {
    if (l.i !== id) return l
    return clampItem(
      {
        ...l,
        x: l.x + (delta.dx ?? 0),
        y: l.y + (delta.dy ?? 0),
        w: l.w + (delta.dw ?? 0),
        h: l.h + (delta.dh ?? 0),
      },
      columns,
    )
  })
}

/** Comparable representation of a layout (order independent, only geometry). */
export function layoutKey(layout: GridLayoutItem[]): string {
  return JSON.stringify(
    [...layout].sort((a, b) => a.i.localeCompare(b.i)).map((l) => [l.i, l.x, l.y, l.w, l.h]),
  )
}

/** Bounded undo/redo history of snapshots. */
export class History<T> {
  private past: T[] = []
  private future: T[] = []
  constructor(private readonly limit = 50) {}

  push(snapshot: T): void {
    this.past.push(snapshot)
    if (this.past.length > this.limit) this.past.shift()
    this.future = []
  }
  undo(current: T): T | null {
    const prev = this.past.pop()
    if (prev === undefined) return null
    this.future.push(current)
    return prev
  }
  redo(current: T): T | null {
    const next = this.future.pop()
    if (next === undefined) return null
    this.past.push(current)
    return next
  }
  clear(): void {
    this.past = []
    this.future = []
  }
  get canUndo(): boolean {
    return this.past.length > 0
  }
  get canRedo(): boolean {
    return this.future.length > 0
  }
  get size(): number {
    return this.past.length
  }
}
