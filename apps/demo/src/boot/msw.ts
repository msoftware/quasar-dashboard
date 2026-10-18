import { defineBoot } from '#q-app'

export default defineBoot(async () => {
  if (import.meta.env.VITE_MOCK_API !== 'true') return
})
