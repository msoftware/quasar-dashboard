# 7. API-Client

Die API-Schicht (`src/api/`) ist unabhängig von Vue und Pinia. Sie besteht aus:

| Datei             | Inhalt                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `http-client.ts`  | `createApiClient(options)` – fetch-basierter JSON-Client mit Timeout und Abbruch           |
| `errors.ts`       | `ApiError`, `toApiError`, `errorFromResponse`, `messageFromBody`                           |
| `query-string.ts` | `encodeQuery` (Listen-Query als JSON in `q`), `filenameFromContentDisposition`             |
| `endpoints/*.ts`  | typisierte Ressourcen-Module: `datasets`, `charts`, `dashboards`, `databases`, `chartData` |
| `index.ts`        | `createDashboardApi(client)` – fasst alle Module zusammen                                  |

In der App erhältst du die fertige Instanz über [`useDashboardApi()`](05-composables.md#usedashboardapi).

## Request-Verhalten

- **URL:** `{baseUrl}{apiPrefix}{path}{query}` – z. B. `https://bi.example.com/api/v1/chart/data`.
- **Header:** `Accept: application/json`, bei Body `Content-Type: application/json; charset=utf-8`,
  danach die statischen `headers` aus den Optionen.
- **Credentials:** `credentials: 'omit'` (keine Cookies). Wer Cookies braucht, setzt sie im eigenen
  `fetch` (siehe [Konfiguration](03-konfiguration.md#32-authentifizierung)).
- **Timeout:** `AbortSignal.any([signal, AbortSignal.timeout(requestTimeoutMs)])`.
- **Antworten:** `204` → `undefined`; leerer Body → `undefined`; ungültiges JSON → `ApiError`
  „Invalid JSON response“.
- **Nicht-2xx:** Der Client liest den Body (JSON oder Text) und wirft `ApiError` mit Status und Body.

## Listen-Queries

Listen-Endpunkte bekommen ein `ListQuery`-Objekt. Es wird als **URL-kodiertes JSON** im Parameter `q`
übertragen (nie Rison):

```ts
await api.dashboards.list({
  filters: [{ col: 'dashboard_title', opr: 'ct', value: 'Sales' }],
  order_column: 'changed_on',
  order_direction: 'desc',
  page: 0, // 0-basiert
  page_size: 25, // max. 100
})
// GET /api/v1/dashboard/?q=%7B%22filters%22%3A%5B…%5D%2C%22page%22%3A0…%7D
```

Operatoren: `eq`, `neq`, `ct` (enthält, ohne Groß-/Kleinschreibung), `sw` (beginnt mit), `gt`, `lt`,
`in`. Alle anderen Query-Objekte werden als einzelne Parameter kodiert (`?search=EM&limit=100`).

## Endpunkte

```ts
const api = useDashboardApi()
```

| Aufruf                                                                 | HTTP                                         | Rückgabe                          |
| ---------------------------------------------------------------------- | -------------------------------------------- | --------------------------------- |
| `api.databases.list(q?)`                                               | `GET /database/`                             | `ListResponse<Database>`          |
| `api.databases.get(id)`                                                | `GET /database/{id}`                         | `SingleResponse<Database>`        |
| `api.datasets.list(q?)`                                                | `GET /dataset/`                              | `ListResponse<DatasetListItem>`   |
| `api.datasets.get(id)`                                                 | `GET /dataset/{id}`                          | `SingleResponse<Dataset>`         |
| `api.datasets.columnValues(id, column, { search?, limit?, filters? })` | `GET /dataset/{id}/column/{col}/values`      | `ColumnValuesResponse`            |
| `api.charts.list(q?)`                                                  | `GET /chart/`                                | `ListResponse<Chart>`             |
| `api.charts.get(id)`                                                   | `GET /chart/{id}`                            | `SingleResponse<Chart>`           |
| `api.charts.create(body)`                                              | `POST /chart/`                               | `SingleResponse<Chart>`           |
| `api.charts.update(id, body)`                                          | `PUT /chart/{id}`                            | `SingleResponse<Chart>`           |
| `api.charts.remove(id)`                                                | `DELETE /chart/{id}`                         | `{ message }`                     |
| `api.charts.data(id)`                                                  | `GET /chart/{id}/data?format=json`           | `ChartDataResponse`               |
| `api.dashboards.list(q?)`                                              | `GET /dashboard/`                            | `ListResponse<DashboardListItem>` |
| `api.dashboards.get(idOrSlug)`                                         | `GET /dashboard/{idOrSlug}`                  | `SingleResponse<Dashboard>`       |
| `api.dashboards.charts(idOrSlug)`                                      | `GET /dashboard/{idOrSlug}/charts`           | `{ result: Chart[] }`             |
| `api.dashboards.create(body)`                                          | `POST /dashboard/`                           | `SingleResponse<Dashboard>`       |
| `api.dashboards.update(id, body)`                                      | `PUT /dashboard/{id}`                        | `SingleResponse<Dashboard>`       |
| `api.dashboards.updateFilters(id, filters)`                            | `PUT /dashboard/{id}/filters`                | `SingleResponse<Dashboard>`       |
| `api.dashboards.remove(id)`                                            | `DELETE /dashboard/{id}`                     | `{ message }`                     |
| `api.chartData.query(context, signal?)`                                | `POST /chart/data` (`result_format: 'json'`) | `ChartDataResponse`               |
| `api.chartData.csv(context, signal?)`                                  | `POST /chart/data` (`result_format: 'csv'`)  | `{ blob, filename }`              |

Leseaufrufe akzeptieren ein optionales `AbortSignal` als letztes Argument.

## Fehlerbehandlung

Jeder Fehler wird zu einem `ApiError` normalisiert:

```ts
class ApiError extends Error {
  status: number // HTTP-Status; 0 bei Netzwerk, Timeout, Abbruch
  body: ApiErrorBody | null // Superset-artiger Fehler-Body
  kind: 'http' | 'network' | 'timeout' | 'abort'
  get fieldErrors(): Record<string, string[]> // Feldfehler bei 400/422
  get isAbort(): boolean
}
```

| Situation                           | `kind`    | `status`   |
| ----------------------------------- | --------- | ---------- |
| Server antwortet mit 4xx/5xx        | `http`    | Statuscode |
| keine Verbindung, DNS, CORS         | `network` | 0          |
| Timeout überschritten               | `timeout` | 0          |
| eigener `AbortController` / Unmount | `abort`   | 0          |

Die Meldung (`message`) stammt aus dem Body: String-`message`, sonst die Feldfehler
(„slug: Slug already exists.“), sonst `errors[0].message`, sonst `HTTP <status>`.

`ApiError`, `isApiError` und `isAbortError` sind öffentlich exportiert:

```ts
import { isAbortError, isApiError } from '@jentsch/quasar-dashboard'

try {
  await dashboards.create({ dashboard_title: 'Q3', slug: 'q3' })
} catch (e) {
  if (isAbortError(e)) return
  if (isApiError(e) && e.status === 409) notify('Slug ist bereits vergeben')
  else if (isApiError(e) && e.kind === 'network') notify('Server nicht erreichbar')
  else throw e
}
```

### Abbrüche ignorieren

Abgebrochene Requests sind kein Fehler für den Nutzer. Die Stores und Composables ignorieren
`kind === 'abort'`. Halte dich in eigenem Code an dasselbe Muster:

```ts
const controller = new AbortController()
try {
  const res = await api.chartData.query(context, controller.signal)
} catch (e) {
  if ((e as { kind?: string }).kind === 'abort') return
  throw e
}
```

## Eigenen Client verwenden (fortgeschritten)

Für Tests oder Werkzeuge außerhalb einer Vue-App lässt sich der Client direkt erzeugen. Die Funktionen
sind nicht über die Paket-Exporte erreichbar, sondern nur innerhalb des Monorepos per relativem Import.
Sie können sich ändern:

```ts
// z. B. in packages/dashboard/test/…
import { createApiClient, createDashboardApi } from '../../src/api'

const api = createDashboardApi(createApiClient({ baseUrl: 'http://localhost:9000' }))
```

In Unit-Tests der Bibliothek erledigt das `createTestContext()` in `test/unit/helpers.ts`.

## Abweichungen von Superset

Der Vertrag ist Superset-_ähnlich_, nicht -kompatibel:

| Thema                                                       | Superset                        | Diese API                                                          |
| ----------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------ |
| Listen-Query `q`                                            | Rison (JSON toleriert)          | ausschließlich JSON                                                |
| `params`, `position_json`, `json_metadata`, `query_context` | JSON-Strings                    | JSON-Objekte                                                       |
| Auth                                                        | Cookies/JWT + CSRF              | keine; über eigenes `fetch` lösbar                                 |
| `datasource` in Charts                                      | `"1__table"`-String im Formular | ebenso in `params.datasource`, im Chart zusätzlich `datasource_id` |

Ein Adapter für ein echtes Superset müsste diese Punkte im eigenen `fetch` oder in einem Proxy
übersetzen. Siehe [Backend-Anbindung](11-backend-anbindung.md).
