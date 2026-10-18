import { setupServer, type SetupServer } from 'msw/node'
import type { MockDb } from './db/schema'
import { createDb, type CreateDbOptions } from './db/store'
import { createHandlers, type CreateHandlersOptions } from './handlers'

export interface MockServerOptions extends Omit<CreateHandlersOptions, 'db'> {
  db?: MockDb
  dbOptions?: CreateDbOptions
}

/** Creates an MSW node server (Vitest node project). Latency defaults to 0. */
export function createMockServer(options: MockServerOptions = {}): {
  server: SetupServer
  db: MockDb
} {
  const db = options.db ?? createDb(options.dbOptions)
  const server = setupServer(...createHandlers({ latencyMs: 0, ...options, db }))
  return { server, db }
}

export { createDb, createHandlers }
export * as scenarios from './scenarios'
export type { MockDb }
