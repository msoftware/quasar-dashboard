import { defineBoot } from '#q-app'
import { createI18n } from 'vue-i18n'
import { Quasar } from 'quasar'
import quasarDe from 'quasar/lang/de'
import quasarEn from 'quasar/lang/en-US'
import de from '@/i18n/de'
import en from '@/i18n/en'

export type DemoLocale = 'de' | 'en'
const STORAGE_KEY = 'qd-demo-locale'

export const i18n = createI18n({
  legacy: false,
  locale: 'de' as DemoLocale,
  fallbackLocale: 'en',
  messages: { de, en },
})

/** Switches vue-i18n and the Quasar language pack together. */
export function setLocale(locale: DemoLocale): void {
  i18n.global.locale.value = locale
  Quasar.lang.set(locale === 'de' ? quasarDe : quasarEn)
  document.documentElement.lang = locale
  try {
    localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    // ignore (private mode)
  }
}

function readStoredLocale(): DemoLocale {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'de'
  } catch {
    return 'de'
  }
}

export default defineBoot(({ app }) => {
  app.use(i18n)
  setLocale(readStoredLocale())
})
