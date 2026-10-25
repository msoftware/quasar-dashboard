import { defineBoot } from '#q-app'
import { Dark } from 'quasar'
import { watch } from 'vue'

const STORAGE_KEY = 'qd-demo-dark'

/** Keeps the dark mode choice across reloads (like the language, see boot/i18n). */
export default defineBoot(() => {
  try {
    if (localStorage.getItem(STORAGE_KEY) === 'true') Dark.set(true)
  } catch {
    // ignore (private mode)
  }
  watch(
    () => Dark.isActive,
    (active) => {
      try {
        localStorage.setItem(STORAGE_KEY, String(active))
      } catch {
        // ignore (private mode)
      }
    },
  )
})
