import { defineBoot } from '#q-app'
import { createQuasarDashboard } from '@acme/quasar-dashboard'
import '@acme/quasar-dashboard/style.css'

export default defineBoot(({ app }) => {
  app.use(createQuasarDashboard({ baseUrl: import.meta.env.VITE_API_BASE_URL ?? '' }))
})
