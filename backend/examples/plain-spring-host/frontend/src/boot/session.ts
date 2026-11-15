import { defineBoot } from '#q-app'
import { useSessionStore } from '@/stores/session'

/**
 * Before the first route is resolved: is there a session already (page reload, second tab)?
 * The router guard needs the answer.
 */
export default defineBoot(async ({ store }) => {
  await useSessionStore(store).restore()
})
