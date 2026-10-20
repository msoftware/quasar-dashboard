import { defineBoot } from '#q-app'
import { MOCK_API } from '@/mock-mode'

declare global {
  interface Window {
    /** Mock control for manual testing / the E2E fallback (only in mock mode). */
    __qdMock?: {
      reset: () => void
      use: (...handlers: unknown[]) => void
      resetHandlers: () => void
    }
  }
}

/**
 * Starts the MSW worker when VITE_MOCK_API=true. The mock backend is imported dynamically, so it is
 * not part of a production bundle without mocks. `?mswReset=1` restores the seed data.
 */
export default defineBoot(async () => {
  if (!MOCK_API) return
  const { createMockWorker } = await import('@jentsch/mock-backend/browser')
  const { worker, db } = createMockWorker({
    latencyMs: 150,
    dbOptions: { persist: { storage: window.localStorage } },
  })
  if (new URLSearchParams(window.location.search).has('mswReset')) db.reset()
  await worker.start({
    serviceWorker: {
      url: `${import.meta.env.BASE_URL ?? '/'}mockServiceWorker.js`.replace('//', '/'),
    },
    onUnhandledFrame: 'bypass',
    quiet: true,
  })
  window.__qdMock = {
    reset: () => db.reset(),
    use: (...handlers) => worker.use(...(handlers as Parameters<typeof worker.use>)),
    resetHandlers: () => worker.resetHandlers(),
  }
})
