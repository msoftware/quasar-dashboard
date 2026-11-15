import { defineBoot } from '#q-app'
import { createQuasarDashboard } from '@jentsch/quasar-dashboard'
import '@jentsch/quasar-dashboard/style.css'
import { createDashboardFetch } from '@/api/app-fetch'
import { useSessionStore } from '@/stores/session'

/** The dashboard library in the existing app: where its API is and how its requests log in. */
export default defineBoot(({ app, store }) => {
  const session = useSessionStore(store)
  app.use(
    createQuasarDashboard({
      baseUrl: '', // same origin as the app
      // servlet mapping /api/bi/* + quasar-dashboard.api-prefix=/v1 of the backend
      apiPrefix: '/api/bi/v1',
      // the login of the app; a 401 ends the session in the app as well
      fetch: createDashboardFetch(() => session.expire()),
    }),
  )
})
