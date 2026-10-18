import type { HttpHandler } from 'msw'
import type { MockDb } from '../db/schema'
import { createDb } from '../db/store'
import { chartDataHandlers } from './chartData'
import { chartHandlers } from './charts'
import { dashboardHandlers } from './dashboards'
import { databaseHandlers } from './databases'
import { datasetHandlers } from './datasets'
import type { MockContext } from './util'

export interface CreateHandlersOptions {
  /** Origin the handlers match. `*` (default) matches every origin so `baseUrl` stays free. */
  baseUrl?: string
  /** Default `/api/v1`. */
  apiPrefix?: string
  /** Simulated latency per request (default 150 ms). */
  latencyMs?: number
  /** Database instance (default: fresh seed DB). */
  db?: MockDb
}

/** Creates all MSW handlers of the mock backend. */
export function createHandlers(options: CreateHandlersOptions = {}): HttpHandler[] {
  const db = options.db ?? createDb()
  const base = (options.baseUrl ?? '*').replace(/\/$/, '')
  const ctx: MockContext = {
    base,
    apiPrefix: options.apiPrefix ?? '/api/v1',
    latencyMs: options.latencyMs ?? 150,
    db,
    now: () => db.now(),
  }
  return [
    // order matters: specific routes (`/chart/data`) before parametrised ones (`/chart/:id`)
    ...chartDataHandlers(ctx),
    ...databaseHandlers(ctx),
    ...datasetHandlers(ctx),
    ...chartHandlers(ctx),
    ...dashboardHandlers(ctx),
  ]
}

export type { MockContext }
