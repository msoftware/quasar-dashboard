// Configuration for your app
// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file

import { defineConfig } from '#q-app'
import { fileURLToPath } from 'node:url'

const libSrc = (path: string) =>
  fileURLToPath(new URL(`../../packages/dashboard/src/${path}`, import.meta.url))

/**
 * During development (and the default build) the library is consumed from its sources so HMR works.
 * `QD_USE_DIST=true` (script `build:dist`) builds against `packages/dashboard/dist` instead,
 * which proves that the published package is consumable.
 */
const useDist = process.env.QD_USE_DIST === 'true'

/**
 * `QD_API_PROXY=http://localhost:8080` forwards `/api` of the dev server to a real backend (e.g. the
 * Spring Boot demo), so the browser stays on one origin and no CORS configuration is needed.
 */
const apiProxy = process.env.QD_API_PROXY

export default defineConfig((ctx) => {
  return {
    boot: ['i18n', 'dark', 'msw', 'dashboard'],

    css: ['app.scss'],

    extras: ['roboto-font', 'material-icons'],

    build: {
      target: {},
      vueRouterMode: 'history',
      // SRS: VITE_* variables; `.env.development` in dev, `.env.e2e` when QD_ENV=e2e.
      // Process env always wins (Playwright's webServer sets VITE_MOCK_API=false).
      env: {
        clientPrefix: 'VITE_',
        file: [
          ...(ctx.dev ? ['.env.development'] : []),
          ...(process.env.QD_ENV === 'e2e' ? ['.env.e2e'] : []),
        ],
      },
      typescript: {
        strict: true,
        vueShim: false,
        // mirror the dev alias for vue-tsc / IDE (paths are relative to .quasar/)
        extendTsConfig(tsConfig) {
          tsConfig.compilerOptions ??= {}
          tsConfig.compilerOptions.paths = {
            ...tsConfig.compilerOptions.paths,
            '@jentsch/quasar-dashboard': ['./../../../packages/dashboard/src/index.ts'],
          }
        },
      },
      extendViteConf(viteConf) {
        if (useDist) return
        const aliases = [
          { find: /^@jentsch\/quasar-dashboard$/, replacement: libSrc('index.ts') },
          {
            find: /^@jentsch\/quasar-dashboard\/style\.css$/,
            replacement: libSrc('styles/index.scss'),
          },
        ]
        viteConf.resolve ??= {}
        const current = viteConf.resolve.alias
        if (Array.isArray(current)) {
          viteConf.resolve.alias = [...aliases, ...current]
        } else {
          viteConf.resolve.alias = [
            ...aliases,
            ...Object.entries(current ?? {}).map(([find, replacement]) => ({
              find,
              replacement: String(replacement),
            })),
          ]
        }
      },
    },

    devServer: {
      open: false,
      ...(apiProxy && {
        proxy: {
          '/api': {
            target: apiProxy,
            changeOrigin: true,
            // browsers send Origin on same-origin POST/PUT too; with the rewritten Host header the
            // backend would treat them as cross-origin requests and reject them (403)
            configure: (proxy) => proxy.on('proxyReq', (req) => req.removeHeader('origin')),
          },
        },
      }),
    },

    framework: {
      config: {
        dark: false,
      },
      lang: 'de',
      plugins: ['Notify', 'Dialog', 'Loading', 'Dark'],
    },

    animations: [],
  }
})
