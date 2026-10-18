import { setupWorker, type SetupWorker } from 'msw/browser'
import type { MockDb } from './db/schema'
import { createDb, type CreateDbOptions } from './db/store'
import { createHandlers, type CreateHandlersOptions } from './handlers'

export interface MockWorkerOptions extends Omit<CreateHandlersOptions, 'db'> {
  db?: MockDb
  dbOptions?: CreateDbOptions
}

/** Creates a service worker (browser) serving the mock API. Start it with `worker.start()`. */
export function createMockWorker(options: MockWorkerOptions = {}): {
  worker: SetupWorker
  db: MockDb
} {
  const db = options.db ?? createDb(options.dbOptions)
  const worker = setupWorker(...createHandlers({ ...options, db }))
  return { worker, db }
}

export { createDb, createHandlers }
export * as scenarios from './scenarios'
export type { MockDb }
