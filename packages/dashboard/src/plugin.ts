import { inject, type App, type Plugin } from 'vue'
import { createI18n, I18nInjectionKey, type I18n } from 'vue-i18n'
import { createApiClient, createDashboardApi } from './api'
import { messages, type QdLocale } from './i18n'
import type { QuasarDashboardOptions } from './options'
import { QD_API_KEY, QD_OPTIONS_KEY, QD_TEST_MODE } from './keys'
import { resolveOptions } from './options'
import { registerECharts } from './viz/echarts'
import { registerBuiltinVizTypes } from './viz/builtins'
import QdDatasetBrowser from './components/dataset/QdDatasetBrowser.vue'
import QdDatasetPreview from './components/dataset/QdDatasetPreview.vue'
import QdChartList from './components/explore/QdChartList.vue'
import QdChartBuilder from './components/explore/QdChartBuilder.vue'
import QdChartRenderer from './components/explore/QdChartRenderer.vue'
import QdDashboardList from './components/dashboard/QdDashboardList.vue'
import QdDashboard from './components/dashboard/QdDashboard.vue'

export type { QuasarDashboardOptions } from './options'

/**
 * The host's vue-i18n instance. vue-i18n provides it under a per-instance symbol stored on the
 * app (`app.__VUE_I18N_SYMBOL__`); the global `I18nInjectionKey` is the fallback.
 */
function findHostI18n(app: App): I18n | null {
  const symbol = (app as App & { __VUE_I18N_SYMBOL__?: symbol }).__VUE_I18N_SYMBOL__
  const found = app.runWithContext(
    () =>
      (symbol ? inject<I18n | null>(symbol, null) : null) ??
      inject<I18n | null>(I18nInjectionKey, null),
  )
  return found && typeof found === 'object' && 'global' in found ? found : null
}

function installMessages(app: App, options: QuasarDashboardOptions): void {
  const i18n = findHostI18n(app)
  if (i18n) {
    for (const locale of Object.keys(messages) as QdLocale[]) {
      i18n.global.mergeLocaleMessage(locale, messages[locale])
    }
    return
  }
  if (options.locale) {
    app.use(
      createI18n({
        legacy: false,
        locale: options.locale,
        fallbackLocale: 'en',
        messages: { de: messages.de, en: messages.en },
      }),
    )
    return
  }
  throw new Error(
    '[@jentsch/quasar-dashboard] vue-i18n is required: install a vue-i18n instance (legacy: false) with ' +
      'app.use(i18n) before createQuasarDashboard(), or pass the `locale` option so the plugin creates one.',
  )
}

/**
 * Vue plugin of the dashboard library. Provides the API client, merges the `qd` messages into the
 * host's vue-i18n instance, registers ECharts modules, viz types and (optionally) the components.
 * Uses the host's Pinia instance (it never creates one).
 *
 * @example
 * app.use(createQuasarDashboard({ baseUrl: '' }))
 */
export function createQuasarDashboard(options: QuasarDashboardOptions): Plugin {
  return {
    install(app: App) {
      const resolved = resolveOptions(options)
      const client = createApiClient({
        baseUrl: resolved.baseUrl,
        apiPrefix: resolved.apiPrefix,
        requestTimeoutMs: resolved.requestTimeoutMs,
        ...(options.fetch && { fetch: options.fetch }),
        ...(options.headers && { headers: options.headers }),
      })
      app.provide(QD_API_KEY, createDashboardApi(client))
      app.provide(QD_OPTIONS_KEY, resolved)
      app.provide(QD_TEST_MODE, options.testMode ?? false)
      installMessages(app, options)
      registerECharts()
      registerBuiltinVizTypes()
      if (options.registerGlobalComponents ?? true) {
        app.component('QdDatasetBrowser', QdDatasetBrowser)
        app.component('QdDatasetPreview', QdDatasetPreview)
        app.component('QdChartList', QdChartList)
        app.component('QdChartBuilder', QdChartBuilder)
        app.component('QdChartRenderer', QdChartRenderer)
        app.component('QdDashboardList', QdDashboardList)
        app.component('QdDashboard', QdDashboard)
      }
    },
  }
}
