import type { ColorSchemeId, SequentialSchemeId } from '../types/viz'

/** Categorical palettes (5, selectable per chart / dashboard). */
export const COLOR_SCHEMES: Record<ColorSchemeId, readonly string[]> = {
  qdDefault: [
    '#1976d2',
    '#ef6c00',
    '#2e7d32',
    '#c62828',
    '#6a1b9a',
    '#00838f',
    '#ad1457',
    '#558b2f',
    '#4e342e',
    '#455a64',
  ],
  qdPastel: [
    '#8ab6e8',
    '#f5b47a',
    '#9fd39b',
    '#ee9a9a',
    '#c5a3dc',
    '#86d1d8',
    '#f2a6c8',
    '#c3dd9a',
    '#c9b2a6',
    '#aab7c1',
  ],
  qdVivid: [
    '#0057ff',
    '#ff3d00',
    '#00c853',
    '#d50000',
    '#aa00ff',
    '#00b8d4',
    '#ff4081',
    '#64dd17',
    '#ffab00',
    '#304ffe',
  ],
  qdEarth: [
    '#8d6e63',
    '#a1887f',
    '#6d4c41',
    '#c0a16b',
    '#7c8c5a',
    '#5d7a6a',
    '#b5651d',
    '#8b5a2b',
    '#556b2f',
    '#704214',
  ],
  qdMono: [
    '#0d47a1',
    '#1565c0',
    '#1976d2',
    '#1e88e5',
    '#2196f3',
    '#42a5f5',
    '#64b5f6',
    '#90caf9',
    '#bbdefb',
    '#e3f2fd',
  ],
}

export const COLOR_SCHEME_IDS = Object.keys(COLOR_SCHEMES) as ColorSchemeId[]

/** Sequential palettes for heatmaps / visualMap. */
export const SEQUENTIAL_SCHEMES: Record<SequentialSchemeId, readonly string[]> = {
  blues: ['#eff3ff', '#bdd7e7', '#6baed6', '#3182bd', '#08519c'],
  greens: ['#edf8e9', '#bae4b3', '#74c476', '#31a354', '#006d2c'],
  reds: ['#fee5d9', '#fcae91', '#fb6a4a', '#de2d26', '#a50f15'],
  oranges: ['#feedde', '#fdbe85', '#fd8d3c', '#e6550d', '#a63603'],
  viridis: ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'],
}

export const SEQUENTIAL_SCHEME_IDS = Object.keys(SEQUENTIAL_SCHEMES) as SequentialSchemeId[]

export function categoricalColors(id: string | null | undefined): string[] {
  return [...(COLOR_SCHEMES[(id ?? 'qdDefault') as ColorSchemeId] ?? COLOR_SCHEMES.qdDefault)]
}

export function sequentialColors(id: string | null | undefined): string[] {
  return [
    ...(SEQUENTIAL_SCHEMES[(id ?? 'blues') as SequentialSchemeId] ?? SEQUENTIAL_SCHEMES.blues),
  ]
}

/** Linear interpolation in a sequential palette, t ∈ [0, 1]. */
export function interpolateColor(colors: readonly string[], t: number): string {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0))
  const pos = clamped * (colors.length - 1)
  const i = Math.floor(pos)
  const a = colors[i] ?? colors[0] ?? '#000000'
  const b = colors[Math.min(i + 1, colors.length - 1)] ?? a
  const f = pos - i
  const parse = (hex: string) => [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16))
  const ca = parse(a)
  const cb = parse(b)
  return `#${ca
    .map((v, k) =>
      Math.round(v + ((cb[k] ?? v) - v) * f)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/** Readable text color (black/white) for a background color (WCAG relative luminance). */
export function contrastText(hex: string): '#000000' | '#ffffff' {
  const [r, g, b] = [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16) / 255) as [
    number,
    number,
    number,
  ]
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  return lum > 0.179 ? '#000000' : '#ffffff'
}
