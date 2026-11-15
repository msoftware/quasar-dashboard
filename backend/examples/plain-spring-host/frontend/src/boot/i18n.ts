import { defineBoot } from '#q-app'
import { createI18n } from 'vue-i18n'
import de from '@/i18n/de'
import en from '@/i18n/en'

/** The vue-i18n instance of the app; the dashboard plugin adds its texts (namespace `qd`) to it. */
export const i18n = createI18n({
  legacy: false, // the library needs the composition mode
  locale: 'de',
  fallbackLocale: 'en',
  messages: { de, en },
})

export default defineBoot(({ app }) => {
  app.use(i18n)
})
