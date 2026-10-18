import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { quasar, transformAssetUrls } from '@quasar/vite-plugin'
import dts from 'vite-plugin-dts'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [
    vue({ template: { transformAssetUrls } }),
    quasar(),
    dts({
      tsconfigPath: './tsconfig.json',
      entryRoot: 'src',
      include: ['src'],
      insertTypesEntry: true,
    }),
  ],
  build: {
    lib: {
      entry: fileURLToPath(new URL('src/index.ts', import.meta.url)),
      formats: ['es'],
      fileName: 'index',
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
