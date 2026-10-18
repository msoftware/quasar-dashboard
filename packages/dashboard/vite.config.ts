import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { quasar, transformAssetUrls } from '@quasar/vite-plugin'
import dts from 'vite-plugin-dts'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const src = (path: string) => fileURLToPath(new URL(`src/${path}`, import.meta.url))

/**
 * `utils/time-range.ts` re-exports the shared grammar of the mock backend (bundled into the JS).
 * Its declarations are inlined so `dist` never points outside of the package.
 */
function sharedTimeRangeDeclarations(): string {
  const file = fileURLToPath(new URL('../mock-backend/src/shared/time-range.ts', import.meta.url))
  return ts.transpileDeclaration(readFileSync(file, 'utf8'), {
    compilerOptions: { declaration: true, emitDeclarationOnly: true },
  }).outputText
}

export default defineConfig({
  plugins: [
    vue({ template: { transformAssetUrls } }),
    quasar(),
    dts({
      tsconfigPath: './tsconfig.json',
      processor: 'vue',
      entryRoot: 'src',
      include: ['src'],
      insertTypesEntry: true,
      beforeWriteFile: (filePath, content) =>
        /[\\/]utils[\\/]time-range\.d\.ts$/.test(filePath)
          ? { filePath, content: sharedTimeRangeDeclarations() }
          : { filePath, content },
    }),
  ],
  build: {
    lib: {
      // `i18n/*` are separate entries for the `./i18n/*` subpath export
      entry: {
        index: src('index.ts'),
        'i18n/de': src('i18n/de.ts'),
        'i18n/en': src('i18n/en.ts'),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    cssCodeSplit: false,
    sourcemap: true,
    rollupOptions: {
      external: [
        /^vue($|\/)/,
        /^quasar($|\/)/,
        /^@quasar\//,
        'pinia',
        'vue-i18n',
        /^echarts($|\/)/,
        'vue-echarts',
        'vue-router',
      ],
      output: { assetFileNames: 'style.css' },
    },
  },
})
