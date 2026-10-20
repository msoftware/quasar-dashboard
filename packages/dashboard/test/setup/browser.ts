import { afterEach } from 'vitest'
import { page } from 'vitest/browser'
import { config } from 'vitest-browser-vue'
import { Quasar, Notify, Dialog, Loading, Dark } from 'quasar'
import { createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import 'quasar/dist/quasar.css'
import '@quasar/extras/material-icons/material-icons.css'
import '@quasar/extras/roboto-font/roboto-font.css'
import { createQuasarDashboard } from '../../src/plugin'
import { SEED_NOW } from '@jentsch/mock-backend'
import '../../src/styles/index.scss'
import './browser-test.css'

declare const __QD_SCREENSHOT_DIR__: string

/** Fresh plugin set per mounted component (Quasar, Pinia, i18n, dashboard plugin). */
config.global.plugins = []
config.global.plugins.push([Quasar, { plugins: { Notify, Dialog, Loading, Dark } }])
config.global.plugins.push({
  install(app) {
    app.use(createPinia())
    app.use(
      createI18n({
        legacy: false,
        locale: 'de',
        fallbackLocale: 'en',
        messages: { de: {}, en: {} },
      }),
    )
    app.use(createQuasarDashboard({ baseUrl: '', testMode: true, now: () => new Date(SEED_NOW) }))
  },
})

// a screenshot after every component test (test-results/vitest-screenshots)
afterEach(async ({ task }) => {
  const name = `${task.file?.name ?? 'unknown'}__${task.name}`.replace(/[^\w.-]+/g, '_')
  // whole document: teleported content (dialogs, menus) is included
  await page.screenshot({
    path: `${__QD_SCREENSHOT_DIR__}/${name}.png`,
    element: document.documentElement,
  })
})
