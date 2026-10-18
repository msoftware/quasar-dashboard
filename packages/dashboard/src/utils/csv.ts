import { slugify } from './slug'

export const UTF8_BOM = '﻿'

const pad = (n: number) => String(n).padStart(2, '0')

/** `YYYYMMDD-HHmmss` in local time. */
export function timestamp(date: Date): string {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  )
}

/** `<slugified slice_name>_<YYYYMMDD-HHmmss>.csv` */
export function csvFilename(sliceName: string, date: Date): string {
  return `${slugify(sliceName) || 'export'}_${timestamp(date)}.csv`
}

/** Prepends a UTF-8 BOM (Excel compatibility) unless already present. */
export async function withBom(blob: Blob): Promise<Blob> {
  const head = new Uint8Array(await blob.slice(0, 3).arrayBuffer())
  const hasBom = head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf
  return hasBom ? blob : new Blob([UTF8_BOM, blob], { type: 'text/csv;charset=utf-8' })
}

/** Triggers a browser download of a blob (`URL.createObjectURL`, no file-saver). */
export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
