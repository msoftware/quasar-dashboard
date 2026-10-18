import { defineBoot } from '#q-app'
import { createI18n } from 'vue-i18n'

export default defineBoot(({ app }) => {
  const i18n = createI18n({
    legacy: false,
    locale: 'de',
    fallbackLocale: 'en',
    messages: { de: {}, en: {} },
  })
  app.use(i18n)
})
