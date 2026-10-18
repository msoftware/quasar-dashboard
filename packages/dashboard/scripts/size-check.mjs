// NFR-3: dist/index.js must stay ≤ 250 kB gzip (peers such as echarts, quasar and vue are external).
// Usage: pnpm build && pnpm size-check
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSize } from 'gzip-size'

const LIMIT_KB = 250
const dist = fileURLToPath(new URL('../dist', import.meta.url))

async function jsFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => null)
  if (!entries) throw new Error(`${dir} not found – run the library build first`)
  const nested = await Promise.all(
    entries.map((e) => {
      const path = join(dir, e.name)
      if (e.isDirectory()) return jsFiles(path)
      return e.name.endsWith('.js') || e.name.endsWith('.css') ? [path] : []
    }),
  )
  return nested.flat()
}

const kb = (bytes) => (bytes / 1024).toFixed(1)
const rows = []
for (const file of await jsFiles(dist)) {
  const content = await readFile(file)
  rows.push({
    file: relative(dist, file).replace(/\\/g, '/'),
    raw: content.length,
    gzip: await gzipSize(content),
  })
}
rows.sort((a, b) => b.gzip - a.gzip)

console.log('file'.padEnd(48), 'raw kB'.padStart(10), 'gzip kB'.padStart(10))
for (const r of rows)
  console.log(r.file.padEnd(48), kb(r.raw).padStart(10), kb(r.gzip).padStart(10))
const total = rows.reduce((s, r) => s + r.gzip, 0)
console.log('total'.padEnd(48), ''.padStart(10), kb(total).padStart(10))

// the global stylesheet must be part of style.css (regression: it was only imported by the demo)
const css = await readFile(join(dist, 'style.css'), 'utf8').catch(() => '')
if (!css.includes('.qd-echart-viz{')) {
  console.error('✗ dist/style.css is missing the global .qd-* styles')
  process.exit(1)
}

const entry = rows.find((r) => r.file === 'index.js')
if (!entry) {
  console.error('dist/index.js missing')
  process.exit(1)
}
if (entry.gzip > LIMIT_KB * 1024) {
  console.error(`✗ dist/index.js is ${kb(entry.gzip)} kB gzip (limit ${LIMIT_KB} kB)`)
  process.exit(1)
}
console.log(`✓ dist/index.js ${kb(entry.gzip)} kB gzip ≤ ${LIMIT_KB} kB`)
