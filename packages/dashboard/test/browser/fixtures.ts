import { test as base } from 'vitest'
import { setupWorker, type SetupWorker } from 'msw/browser'
import { createDb, createHandlers, type MockDb } from '@jentsch/mock-backend'

/** One worker for the whole run (MSW recommendation: no stop() per test), fresh DB per test. */
export const db = createDb()
export const worker = setupWorker(...createHandlers({ db, latencyMs: 0 }))
let started: Promise<unknown> | null = null

export const test = base.extend<{ worker: SetupWorker; db: MockDb }>({
  worker: [
    async ({}, use) => {
      started ??= worker.start({
        quiet: true,
        serviceWorker: { url: '/mockServiceWorker.js' },
        // only API requests must be handled; Vite module/asset requests pass through
        onUnhandledFrame({ frame, defaults }) {
          const data = frame.data as { request?: Request } | undefined
          if (
            frame.protocol === 'http' &&
            data?.request &&
            new URL(data.request.url).pathname.startsWith('/api/')
          ) {
            defaults.error()
          }
        },
      })
      await started
      await use(worker)
      worker.resetHandlers()
      db.reset()
    },
    { auto: true },
  ],
  db: async ({}, use) => {
    await use(db)
  },
})

export { expect } from 'vitest'
