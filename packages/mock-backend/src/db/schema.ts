import type { Chart, Dashboard, Database, Dataset, Id } from '../contract'

/** A fact row. Temporal values are stored as epoch milliseconds. */
export type Row = Record<string, string | number | boolean | null>

/** Metadata tables (serializable, persisted in the demo). */
export interface MockTables {
  databases: Database[]
  datasets: Dataset[]
  charts: Chart[]
  dashboards: Dashboard[]
}

export type TableName = keyof MockTables

/** In-memory database used by the handlers. */
export interface MockDb {
  databases: Map<Id, Database>
  datasets: Map<Id, Dataset>
  charts: Map<Id, Chart>
  dashboards: Map<Id, Dashboard>
  /** Fact rows of a dataset (generated deterministically, never persisted). */
  rows(datasetId: Id): Row[]
  /** Injectable clock (default: SEED_NOW). */
  now(): Date
  nextId(table: TableName): Id
  /** Restores the seed state. */
  reset(): void
  /** Deep copy of the metadata tables. */
  snapshot(): MockTables
  /** Replaces the metadata tables. */
  restore(tables: MockTables): void
  /** Called by the handlers after every mutation (persists if enabled). */
  commit(): void
}
