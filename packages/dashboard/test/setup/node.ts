import { afterAll, afterEach, beforeAll } from 'vitest'
import { createMockServer } from '@jentsch/mock-backend/node'

/** MSW node server with a fresh seed DB per test (no latency). */
export const { server, db } = createMockServer({ latencyMs: 0 })

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  server.resetHandlers()
  db.reset()
})
afterAll(() => server.close())
