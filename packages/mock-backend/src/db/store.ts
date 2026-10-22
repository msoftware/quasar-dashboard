import type { Chart, Dashboard, Database, Dataset, Id } from '../contract'
import { SEED_NOW, generateFacts, seedTables } from './seed'
import type { MockDb, MockTables, Row, TableName } from './schema'

/** Minimal storage interface (window.localStorage compatible). */
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface CreateDbOptions {
  /** Injectable clock. Default: the fixed seed time `2026-06-30T00:00:00Z`. */
  now?: () => Date
  /** Optional persistence of the metadata tables (demo only, off in tests). */
  persist?: { storage: KeyValueStorage; key?: string } | null
}

export const DEFAULT_PERSIST_KEY = 'qd-mock-db'
const PERSIST_VERSION = 1

const clone = <T>(value: T): T => structuredClone(value)

function toMap<T extends { id: Id }>(items: T[]): Map<Id, T> {
  return new Map(items.map((item) => [item.id, item]))
}

/** Creates an isolated in-memory database with seed data. */
export function createDb(options: CreateDbOptions = {}): MockDb {
  const now = options.now ?? (() => new Date(SEED_NOW.getTime()))
  const persist = options.persist ?? null
  const persistKey = persist?.key ?? DEFAULT_PERSIST_KEY

  // facts depend only on the seed time base, so they are generated once per db
  let facts: Map<Id, Row[]> | null = null

  const tables = {
    databases: new Map<Id, Database>(),
    datasets: new Map<Id, Dataset>(),
    charts: new Map<Id, Chart>(),
    dashboards: new Map<Id, Dashboard>(),
  }

  function load(t: MockTables): void {
    tables.databases = toMap(clone(t.databases))
    tables.datasets = toMap(clone(t.datasets))
    // data persisted before `version` existed starts at 1
    tables.charts = toMap(clone(t.charts).map((c) => ({ ...c, version: c.version ?? 1 })))
    tables.dashboards = toMap(clone(t.dashboards).map((d) => ({ ...d, version: d.version ?? 1 })))
  }

  function snapshot(): MockTables {
    return {
      databases: clone([...tables.databases.values()]),
      datasets: clone([...tables.datasets.values()]),
      charts: clone([...tables.charts.values()]),
      dashboards: clone([...tables.dashboards.values()]),
    }
  }

  function readPersisted(): MockTables | null {
    if (!persist) return null
    try {
      const raw = persist.storage.getItem(persistKey)
      if (!raw) return null
      const parsed = JSON.parse(raw) as { version: number; tables: MockTables }
      return parsed.version === PERSIST_VERSION ? parsed.tables : null
    } catch {
      return null
    }
  }

  function writePersisted(): void {
    if (!persist) return
    try {
      persist.storage.setItem(
        persistKey,
        JSON.stringify({ version: PERSIST_VERSION, tables: snapshot() }),
      )
    } catch {
      // storage full / unavailable: persistence is best effort
    }
  }

  load(readPersisted() ?? seedTables())

  const db: MockDb = {
    get databases() {
      return tables.databases
    },
    get datasets() {
      return tables.datasets
    },
    get charts() {
      return tables.charts
    },
    get dashboards() {
      return tables.dashboards
    },
    rows(datasetId) {
      facts ??= generateFacts(SEED_NOW)
      return facts.get(datasetId) ?? []
    },
    now,
    nextId(table: TableName) {
      const ids = [...tables[table].keys()]
      return ids.length === 0 ? 1 : Math.max(...ids) + 1
    },
    reset() {
      load(seedTables())
      if (persist) persist.storage.removeItem(persistKey)
    },
    snapshot,
    restore(t) {
      load(t)
      writePersisted()
    },
    commit() {
      writePersisted()
    },
  }
  return db
}
