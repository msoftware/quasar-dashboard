import { defineBoot } from '#q-app'
import { createQuasarDashboard } from '@jentsch/quasar-dashboard'
import '@jentsch/quasar-dashboard/style.css'

export default defineBoot(({ app }) => {
  const fixedNow = import.meta.env.VITE_QD_NOW
  app.use(
    createQuasarDashboard({
      baseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
      ...(fixedNow && { now: () => new Date(fixedNow) }),
      // E2E: no chart animations (deterministic screenshots)
      testMode: String(import.meta.env.VITE_QD_TEST_MODE) === 'true',
    }),
  )
})
