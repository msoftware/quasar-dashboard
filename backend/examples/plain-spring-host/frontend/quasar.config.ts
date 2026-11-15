// Frontend of the plain-spring-host example: stands for a Quasar app that exists already and gets
// the dashboard built in. See docs/integration-bestehende-anwendung.md, section 10.

import { defineConfig } from '#q-app'
import { fileURLToPath } from 'node:url'

const libSrc = (path: string) =>
  fileURLToPath(new URL(`../../../../packages/dashboard/src/${path}`, import.meta.url))

/**
 * Inside this repository the library is consumed from its sources, so nothing has to be built
 * first. `QD_USE_DIST=true` (script `build:dist`) builds against `packages/dashboard/dist` instead,
 * the way an application outside of this repository consumes the published package.
 */
const useDist = process.env.QD_USE_DIST === 'true'

/** The backend of the example (`./gradlew -p examples/plain-spring-host run`). */
const backend = process.env.HOST_API ?? 'http://localhost:8080'

export default defineConfig(() => {
  return {
    // i18n and the session before the dashboard: the plugin merges its texts into vue-i18n, and its
    // requests carry the login of the app
    boot: ['i18n', 'session', 'dashboard'],

    css: ['app.scss'],

    // the library uses Material Icons, whatever icon set the app itself prefers
    extras: ['roboto-font', 'material-icons'],

    build: {
      target: {},
      // hash routing: the server only has to deliver static files (HostServer)
      vueRouterMode: 'hash',
      typescript: {
        strict: true,
        vueShim: false,
        // mirror the source alias for vue-tsc / IDE (paths are relative to .quasar/)
        extendTsConfig(tsConfig) {
          tsConfig.compilerOptions ??= {}
          tsConfig.compilerOptions.paths = {
            ...tsConfig.compilerOptions.paths,
            '@jentsch/quasar-dashboard': ['./../../../../../packages/dashboard/src/index.ts'],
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
      port: 9100,
      // the browser talks to the dev server only: same origin, so the session cookie of the
      // backend works and no CORS configuration is needed
      proxy: {
        '/api': { target: backend },
      },
    },

    framework: {
      config: {
        dark: false,
      },
      lang: 'de',
      // the dashboard library needs all four
      plugins: ['Notify', 'Dialog', 'Loading', 'Dark'],
    },

    animations: [],
  }
})
