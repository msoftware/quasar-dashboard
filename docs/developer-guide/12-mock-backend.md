# 12. Mock-Backend (`@jentsch/mock-backend`)

Das Mock-Backend simuliert die komplette REST-API mit [MSW](https://mswjs.io). Es dient der
Entwicklung ohne Server, allen automatischen Tests und als Referenzimplementierung des Vertrags.

> Das Paket ist **privat** (nicht veröffentlicht) und liegt als TypeScript-Quelle im Monorepo. Für den
> Produktivbetrieb brauchst du ein echtes Backend ([Kapitel 11](11-backend-anbindung.md)), etwa das
> Spring-Boot-Backend in `backend/`.

Das Mock-Backend ist außerdem die **Spezifikation des Spring-Boot-Backends**: Dessen Beispieldaten
und die erwarteten Ergebnisse seiner Orakel-Tests stammen aus diesem Paket (siehe
[Export für das Spring-Boot-Backend](#export-für-das-spring-boot-backend)).

## Einstiegspunkte

| Import                                    | Inhalt                                                                                                                                              | Einsatz                                         |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `@jentsch/mock-backend`                   | `createDb`, `createHandlers`, `executeQuery`, `computeAggregate`, `seedTables`, `scenarios`, `parseTimeRange`, `toCsv`, `SEED_NOW`, `DATASET_IDS` … | Unit-Tests, eigene Werkzeuge                    |
| `@jentsch/mock-backend/browser`           | `createMockWorker(options)` → `{ worker, db }`                                                                                                      | Service Worker im Browser (Demo, Browser-Tests) |
| `@jentsch/mock-backend/node`              | `createMockServer(options)` → `{ server, db }` (Latenz 0)                                                                                           | Vitest im Node-Modus                            |
| `@jentsch/mock-backend/playwright`        | `createDb`, `createHandlers`, `scenarios`, `SEED_NOW`, `DATASET_IDS`                                                                                | E2E mit `@msw/playwright`                       |
| `@jentsch/mock-backend/scenarios`         | Fehler-/Latenz-Szenarien                                                                                                                            | Tests                                           |
| `@jentsch/mock-backend/shared/time-range` | Zeitbereichs-Grammatik                                                                                                                              | Bibliothek (eingebettet) und Backend            |

## Datenbestand

Deterministisch erzeugt (PRNG mulberry32, Seed 42). „Jetzt“ ist `SEED_NOW = 2026-06-30T00:00:00Z`.

| Dataset (ID)      | Inhalt                                                                                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sales` (1)       | 5000 Bestellzeilen, 2 Jahre: Region, Land, Produktlinie, Kanal, Menge, Preis, Umsatz, Retoure. Gespeicherte Metriken `count`, `total_revenue`, `avg_order_value`. |
| `web_traffic` (2) | stündlich, 90 Tage × 5 Seiten × 3 Geräte: Besuche, Absprungrate                                                                                                   |
| `employees` (3)   | 300 Mitarbeitende: Abteilung, Level, Gehalt, Eintritt, Remote                                                                                                     |
| `inventory` (4)   | Lagerbestände                                                                                                                                                     |

Dazu 10 Charts (je Viz-Typ mindestens einer) und 3 Dashboards: „Sales Overview“
(`sales-overview`, drei native Filter), „Web Traffic“ (`web-traffic`, Auto-Refresh 30 s) und „Leeres
Dashboard“ (`empty`, unveröffentlicht).

## Die Datenbank (`createDb`)

```ts
import { createDb } from '@jentsch/mock-backend'

const db = createDb({
  now: () => new Date('2026-06-30T00:00:00Z'), // Standard: SEED_NOW
  persist: { storage: window.localStorage, key: 'qd-mock-db' }, // optional (Demo)
})
```

| Mitglied                                        | Beschreibung                                                      |
| ----------------------------------------------- | ----------------------------------------------------------------- |
| `databases`, `datasets`, `charts`, `dashboards` | `Map<Id, …>` – direkt les- und änderbar (Tests)                   |
| `rows(datasetId)`                               | Faktenzeilen (generiert, nie persistiert; Zeitwerte als Epoch-ms) |
| `now()`                                         | Uhr der Engine                                                    |
| `nextId(table)`                                 | nächste freie ID                                                  |
| `reset()`                                       | Seed-Zustand wiederherstellen                                     |
| `snapshot()` / `restore(tables)`                | Metadaten sichern/zurückspielen                                   |
| `commit()`                                      | nach Änderungen aufgerufen; persistiert, falls `persist` gesetzt  |

Mit `persist` überleben angelegte Charts und Dashboards ein Neuladen der Seite. Die Faktendaten
werden immer neu erzeugt.

## Handler (`createHandlers`)

```ts
createHandlers({
  db, // Pflicht
  baseUrl: '*', // Origin-Muster; '*' passt auf jeden Origin
  apiPrefix: '/api/v1',
  latencyMs: 150, // simulierte Latenz je Request
})
```

Die Handler validieren wie ein echtes Backend (400/404/409/422) und simulieren einen Ergebnis-Cache
(`is_cached`). Die Query-Engine (`executeQuery`) implementiert die in
[Kapitel 11](11-backend-anbindung.md#verarbeitung-je-query-reihenfolge) beschriebene Pipeline.

## Einsatz im Browser (Entwicklung)

Siehe [Schnellstart › Mock-Modus](01-schnellstart.md#16-ohne-backend-starten-mock-modus). Die
Demo-App bietet zusätzlich:

- `?mswReset` in der URL stellt den Seed wieder her (oder Schaltfläche „Mock-Daten zurücksetzen“).
- `window.__qdMock` im Mock-Modus: `reset()`, `use(...handlers)`, `resetHandlers()`. In der Konsole
  setzt `window.__qdMock.reset()` die Daten zurück. Szenarien lassen sich aus App-Code aktivieren, z. B.
  hinter einem Debug-Schalter:

```ts
import { scenarios } from '@jentsch/mock-backend'

window.__qdMock?.use(scenarios.serverError('/api/v1/chart/data', { once: true }))
```

> Unter einer **unsicheren** Adresse (z. B. `http://192.168.x.x`) gibt es keine Service Worker. MSW
> fängt Requests dann im Fallback-Modus in der Seite ab. Das funktioniert, verhält sich aber im Timing
> anders als unter `localhost`.

## Szenarien

```ts
import { scenarios } from '@jentsch/mock-backend'

worker.use(scenarios.serverError('/api/v1/chart/data', { once: true }))
```

| Szenario                           | Wirkung                                                  | Optionen         |
| ---------------------------------- | -------------------------------------------------------- | ---------------- |
| `serverError(path, opts?)`         | HTTP 500 mit Superset-Fehler-Body                        | `method`, `once` |
| `slow(path, ms, opts?)`            | verzögert und reicht dann an die normalen Handler weiter | `method`, `once` |
| `networkError(path, opts?)`        | Netzwerkfehler (`HttpResponse.error()`)                  | `method`, `once` |
| `emptyResult(opts?)`               | `/chart/data` liefert für jede Query `rowcount: 0`       | `once`           |
| `validationError(message?, opts?)` | `/chart/data` antwortet 422                              | `once`           |

`path` ist der Pfad inkl. Präfix (`/api/v1/chart/data`) und passt auf jeden Origin.

## Einsatz in Tests

**Vitest (Node):**

```ts
import { createMockServer } from '@jentsch/mock-backend/node'

const { server, db } = createMockServer()
beforeAll(() => server.listen())
afterEach(() => {
  server.resetHandlers()
  db.reset()
})
afterAll(() => server.close())
```

**Vitest (Browser):** Ein Worker für den ganzen Lauf mit frischer DB je Test (Fixture in
`packages/dashboard/test/browser/fixtures.ts`).

**Playwright:** `@msw/playwright` mit `defineNetworkFixture`. Die Handler laufen im Node-Prozess, und
die `db` ist im Test direkt prüfbar:

```ts
test('speichert den Chart', async ({ page, db, network }) => {
  network.use(scenarios.slow('/api/v1/chart/data', 500))
  // … UI bedienen …
  expect([...db.charts.values()].some((c) => c.slice_name === 'Neu')).toBe(true)
})
```

Details: [Testing](13-testing.md).

## Erweitern

- **Neue Datasets:** in `db/seed.ts`: Metadaten in `buildDatasets()`, Zeilengenerator (z. B. nach dem
  Vorbild von `salesRows`) in `generateFacts()` eintragen, ID in `DATASET_IDS` ergänzen. Charts und
  Dashboards des Seeds stehen in `chartSeeds()` bzw. `salesOverview()`/`webTraffic()`.
- **Neue Endpunkte:** Handler in `handlers/*.ts`, registriert in `handlers/index.ts`. Fehler über
  `HttpError`/`badRequest`/`notFound` werfen; `guarded()` übersetzt sie in Antworten.
- **Engine-Erweiterungen:** `engine/aggregate.ts` (Pipeline), `engine/filters.ts` (Operatoren),
  `engine/time.ts` (Körnungen), `engine/sql.ts` (Pseudo-SQL), `engine/csv.ts`.
- Der Snapshot-Test in `test/handlers.test.ts` sichert den Seed. Bei gewollten Änderungen den
  Snapshot aktualisieren.

## Export für das Spring-Boot-Backend

```bash
pnpm --filter @jentsch/mock-backend export:backend-fixtures
```

Das Skript `scripts/export-backend-fixtures.export.ts` schreibt zwei Dinge nach `backend/`:

- **Beispieldaten** (`quasar-dashboard-backend-sample-data/…/sampledata/`): `metadata.json` mit
  Datenbanken, Datasets, Charts und Dashboards sowie die Fakten-Tabellen als `facts/*.csv.gz`.
- **Orakel-Fälle** (`quasar-dashboard-backend/src/test/resources/oracle/cases.json`): 85 Abfragen
  mit dem Ergebnis von `executeQuery()`.

Der Export ist deterministisch. Führe ihn aus, wenn du Seed, Engine oder die Liste der Orakel-Fälle
änderst, und lass danach die Java-Tests laufen (`cd backend && ./gradlew build`). Schlagen sie fehl,
muss das Spring-Boot-Backend nachziehen. Details:
[Backend-Handbuch, 12.9](../backend-handbuch/12-am-backend-entwickeln.md#129-beispieldaten-und-orakel-fixtures).
