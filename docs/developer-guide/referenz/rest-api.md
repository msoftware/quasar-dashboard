# Referenz: REST-API

Basis: `{baseUrl}{apiPrefix}` (Standard `/api/v1`). JSON (`application/json; charset=utf-8`), keine
Cookies. Semantik und Hintergründe: [Backend-Anbindung](../11-backend-anbindung.md).

Implementierungen: das Mock-Backend (Referenz, `packages/mock-backend`) und das Spring-Boot-Backend
in `backend/`. Dessen [REST-Kapitel](../../backend-handbuch/05-rest-api.md) zeigt jeden Endpunkt mit
echten Requests und Antworten.

## Endpunkte

| Methode & Pfad                          | Zweck                                                                             | Request                                       | Response                            |
| --------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------- |
| `GET /database/`                        | Datenbanken listen                                                                | `q`                                           | `ListResponse<Database>`            |
| `GET /database/{id}`                    | Detail                                                                            | –                                             | `SingleResponse<Database>`          |
| `GET /dataset/`                         | Datasets listen; filterbar `table_name`, `database`, `schema`                     | `q`                                           | `ListResponse<DatasetListItem>`     |
| `GET /dataset/{id}`                     | Dataset inkl. Spalten und Metriken                                                | –                                             | `SingleResponse<Dataset>`           |
| `GET /dataset/{id}/column/{col}/values` | eindeutige Werte                                                                  | `search`, `limit` (1–10000), `filters` (JSON) | `{ result, count }`                 |
| `GET /chart/`                           | Charts listen; filterbar `slice_name`, `viz_type`, `datasource_id`                | `q`                                           | `ListResponse<Chart>`               |
| `GET /chart/{id}`                       | Detail                                                                            | –                                             | `SingleResponse<Chart>`             |
| `POST /chart/`                          | anlegen (optional in Dashboards einfügen)                                         | `ChartCreate`                                 | `201 SingleResponse<Chart>`         |
| `PUT /chart/{id}`                       | ändern; mit `version` 409 bei fremder Änderung                                    | `Partial<ChartCreate>`                        | `SingleResponse<Chart>`             |
| `DELETE /chart/{id}`                    | löschen, auch aus Dashboards entfernen                                            | –                                             | `{ message: 'OK' }`                 |
| `POST /chart/data`                      | Daten abfragen                                                                    | `QueryContext`                                | `ChartDataResponse` bzw. `text/csv` |
| `GET /chart/{id}/data?format=json\|csv` | Daten eines gespeicherten Charts (immer auf seinem `datasource_id`)               | –                                             | wie oben                            |
| `GET /dashboard/`                       | Dashboards listen; filterbar `dashboard_title`, `published`, `slug`               | `q`                                           | `ListResponse<DashboardListItem>`   |
| `GET /dashboard/{idOrSlug}`             | Detail                                                                            | –                                             | `SingleResponse<Dashboard>`         |
| `GET /dashboard/{idOrSlug}/charts`      | alle Charts des Dashboards                                                        | –                                             | `{ result: Chart[] }`               |
| `POST /dashboard/`                      | anlegen                                                                           | `DashboardCreate`                             | `201 SingleResponse<Dashboard>`     |
| `PUT /dashboard/{id}`                   | ändern (Layout, Metadaten, Eigenschaften); mit `version` 409 bei fremder Änderung | `Partial<DashboardCreate>`                    | `SingleResponse<Dashboard>`         |
| `PUT /dashboard/{id}/filters`           | nur native Filter speichern                                                       | `{ native_filter_configuration }`             | `SingleResponse<Dashboard>`         |
| `DELETE /dashboard/{id}`                | löschen (Charts bleiben)                                                          | –                                             | `{ message: 'OK' }`                 |

## Listen-Query `q`

```
GET /api/v1/dashboard/?q=%7B%22filters%22%3A%5B%7B%22col%22%3A%22dashboard_title%22%2C%22opr%22%3A%22ct%22%2C%22value%22%3A%22Sales%22%7D%5D%2C%22page%22%3A0%2C%22page_size%22%3A25%7D
```

Entschlüsselt: `{ "filters": [{ "col": "dashboard_title", "opr": "ct", "value": "Sales" }], "page": 0, "page_size": 25 }`

| Feld                              | Werte                                                                                         |
| --------------------------------- | --------------------------------------------------------------------------------------------- |
| `filters[].opr`                   | `eq`, `neq`, `ct` (enthält, ohne Groß-/Kleinschreibung), `sw` (beginnt mit), `gt`, `lt`, `in` |
| `order_column`, `order_direction` | Spaltenname, `asc`/`desc`                                                                     |
| `page`, `page_size`               | 0-basiert; Standard 25, max. 100                                                              |

## Antwortformen

```json
// Einzelobjekt
{ "id": 1, "result": { "id": 1, "slice_name": "Revenue by Region", "…": "…" } }

// Liste
{ "count": 42, "ids": [1, 2, 3], "result": [{ "…": "…" }] }

// Fehler 400/404/409: Text oder Feldfehler, nur "message"
{ "message": "Dashboard not found" }
{ "message": { "slug": ["Slug already exists."] } }
{ "message": { "version": ["Chart was changed by someone else. Reload and try again."] } }

// Fehler 422/500/504: Text plus "errors" mit Fehlertyp
{ "message": "Unknown column \"foo\" (columns)", "errors": [{ "message": "…", "error_type": "INVALID_COLUMN_ERROR", "level": "error" }] }
```

| Status    | Bedeutung                                                   | Körper                           |
| --------- | ----------------------------------------------------------- | -------------------------------- |
| 200 / 201 | OK / angelegt                                               | Einzelobjekt oder Liste          |
| 400       | ungültiges `q` oder Payload                                 | `message` (Text oder Feldfehler) |
| 404       | nicht gefunden                                              | `message` (Text)                 |
| 409       | Slug existiert bereits oder veraltete `version`             | `message` (Feldfehler)           |
| 422       | semantisch ungültige Query                                  | `message` + `errors`             |
| 500       | Serverfehler                                                | `message` + `errors`             |
| 504       | Abfrage zu lange (`BACKEND_TIMEOUT_ERROR`, nur Spring Boot) | `message` + `errors`             |

Die `error_type`-Werte stehen in [Backend-Anbindung › Fehlerformat](../11-backend-anbindung.md#fehlerformat).

## Validierung

| Feld              | Regel                                                                           |
| ----------------- | ------------------------------------------------------------------------------- |
| `slice_name`      | 1–250 Zeichen                                                                   |
| `dashboard_title` | 1–500 Zeichen                                                                   |
| `slug`            | `^[a-z0-9-]{1,255}$`, eindeutig (sonst 409)                                     |
| `row_limit`       | 0–50000; fehlend oder `null` = 50000                                            |
| `queries`         | 1–100 je Request                                                                |
| `version`         | Ganzzahl, nur bei `PUT` (Chart, Dashboard, Filter); veraltet → 409              |
| `query_context`   | Objekt oder `null`; `datasource.id` = `datasource_id`                           |
| `row_offset`      | ≥ 0                                                                             |
| Metriken          | gespeichert (Name existiert) oder `SIMPLE`; `SUM/AVG/MIN/MAX` nur auf Zahlen    |
| Spalten/Filter    | Spalten existieren; Operator passt; `TEMPORAL_RANGE` nur auf zeitlichen Spalten |

## Beispiel `POST /chart/data`

Request:

```json
{
  "datasource": { "id": 1, "type": "table" },
  "queries": [
    {
      "columns": ["region"],
      "metrics": ["total_revenue", "count"],
      "filters": [{ "col": "channel", "op": "==", "val": "Online" }],
      "granularity": "order_date",
      "time_range": "Last year",
      "orderby": [["total_revenue", false]],
      "row_limit": 100
    }
  ],
  "result_format": "json",
  "result_type": "full"
}
```

Response (Werte beispielhaft, gekürzt):

```json
{
  "result": [
    {
      "colnames": ["region", "total_revenue", "count"],
      "coltypes": [1, 0, 0],
      "rowcount": 4,
      "data": [
        { "region": "EMEA", "total_revenue": 391220.12, "count": 421 },
        { "region": "AMER", "total_revenue": 362100.5, "count": 389 }
      ],
      "applied_filters": [{ "column": "order_date" }, { "column": "channel" }],
      "rejected_filters": [],
      "from_dttm": 1751241600000,
      "to_dttm": 1782777600000,
      "query": "SELECT region, SUM(revenue) AS \"total_revenue\", COUNT(*) AS \"count\" FROM public.sales WHERE …",
      "is_cached": false,
      "queried_dttm": "2026-06-30T00:00:00.000Z"
    }
  ]
}
```

CSV (`result_format: "csv"`): `text/csv; charset=utf-8`,
`Content-Disposition: attachment; filename="<name>.csv"`, RFC 4180 (Komma, CRLF, Kopfzeile),
zeitliche Werte ISO-8601, nur die erste Query. Text, der mit `=`, `+`, `-`, `@`, Tab oder CR
beginnt, bekommt ein führendes `'`.
