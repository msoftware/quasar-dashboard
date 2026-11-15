# 5. REST-API

Dieses Kapitel beschreibt jeden Endpunkt so, wie die Bibliothek ihn umsetzt: Felder, Validierung,
Statuscodes und Beispiele. Die Beispiele stammen vom Demo-Server (Beispieldaten, „jetzt“ =
`2026-06-30T00:00:00Z`). Wie die Query-Engine Abfragen auswertet, beschreibt
[Kapitel 6](06-query-engine.md).

**Inhalt**

- [5.1 Konventionen](#51-konventionen)
- [5.2 Antwort-Hüllen](#52-antwort-hüllen)
- [5.3 Fehler](#53-fehler)
- [5.4 Listen mit `?q=`](#54-listen-mit-q)
- [5.5 Datenbanken](#55-datenbanken)
- [5.6 Datasets](#56-datasets)
- [5.7 Charts](#57-charts)
- [5.8 Chart-Daten](#58-chart-daten)
- [5.9 Dashboards](#59-dashboards)
- [5.10 Statuscodes je Endpunkt](#510-statuscodes-je-endpunkt)

## 5.1 Konventionen

| Thema             | Regel                                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Basis-URL         | `{context-path}{quasar-dashboard.api-prefix}`, Standard `/api/v1`                                                                            |
| Format            | JSON (`application/json`), CSV nur bei `result_format: "csv"`. Bodies werden unabhängig vom `Content-Type` als JSON gelesen.                 |
| Feldnamen         | snake_case wie in Superset (`slice_name`, `dashboard_title`), Ausnahmen aus dem Vertrag: `expressionType`, `isExtra`, `rowHeight`, `chartId` |
| JSON-Dokumente    | `params`, `query_context`, `position_json`, `json_metadata` sind **Objekte**, keine JSON-Strings                                             |
| `null`            | Felder ohne Wert werden als `null` gesendet, nicht weggelassen                                                                               |
| IDs               | Positive Ganzzahlen. Eine ungültige ID im Pfad (`/chart/abc`, `/chart/0`) ergibt 404 wie eine unbekannte.                                    |
| Schrägstrich      | Listen und Anlegen antworten mit und ohne abschließenden `/` (`/chart` = `/chart/`)                                                          |
| Zeitstempel       | Metadaten: ISO-8601 UTC mit Millisekunden (`2026-06-29T12:00:00.000Z`). Abfrageergebnisse: Epoch-Millisekunden.                              |
| Authentifizierung | Keine eigene; die Anwendung sichert die Pfade ab ([Integrationsguide, Schritt 5](03-integrationsguide.md#schritt-5-absichern))               |

## 5.2 Antwort-Hüllen

| Hülle        | Form                                             | Verwendet von                                          |
| ------------ | ------------------------------------------------ | ------------------------------------------------------ |
| Einzelobjekt | `{ "id": 1, "result": { … } }`                   | `GET/POST/PUT` einzelner Ressourcen                    |
| Liste        | `{ "count": 42, "ids": [ … ], "result": [ … ] }` | Listen; `count` ist die Gesamtzahl vor der Paginierung |
| Ergebnis     | `{ "result": … }`                                | Chart-Daten, Charts eines Dashboards                   |
| Spaltenwerte | `{ "result": [ … ], "count": 7 }`                | Werte einer Spalte; `count` vor dem Limit              |
| Bestätigung  | `{ "message": "OK" }`                            | `DELETE`                                               |

`POST` und `PUT` liefern immer das **vollständige** Objekt nach dem Speichern, inklusive abgeleiteter
Felder wie `changed_on`, `version`, `charts` oder `dashboards`.

### Gleichzeitiges Bearbeiten (`version`)

Charts und Dashboards tragen eine `version` (Ganzzahl, beginnt bei 1). Jedes Schreiben erhöht sie:
`PUT`, `PUT /dashboard/{id}/filters` und auch die Nebenwirkungen eines Charts auf Dashboards (Anhängen
über `dashboards`, Entfernen beim Löschen).

Ein `PUT` kann die Version mitsenden, auf der die Änderung beruht. Passt sie nicht mehr, weil jemand
anderes inzwischen gespeichert hat, schreibt der Server nichts und antwortet mit **409**:

```jsonc
// PUT /chart/1 {"slice_name": "Mine", "version": 1}, gespeichert ist inzwischen Version 2
{ "message": { "version": ["Chart was changed by someone else. Reload and try again."] } }
```

Ohne `version` wird nicht geprüft (Skripte, ältere Clients). Eine `version`, die keine Ganzzahl ist,
ergibt 400 `{"version": ["Must be an integer."]}`. Die Prüfung läuft vor der Feldvalidierung und
gemeinsam mit dem `UPDATE` (`… WHERE id = ? AND version = ?`), sodass auch zwei gleichzeitige
Requests nicht beide gewinnen. Das Frontend sendet die Version bei jedem Speichern.

## 5.3 Fehler

Jeder Fehler hat einen JSON-Körper mit `message`. Dessen Inhalt ist entweder ein Text oder ein
Objekt mit Feldfehlern. Abfragefehler (422), Serverfehler (500) und Zeitüberschreitungen (504)
enthalten zusätzlich `errors[]` mit einem `error_type`.

| Status | Bedeutung                                        | `message`                                                      | `errors[]`                                          |
| ------ | ------------------------------------------------ | -------------------------------------------------------------- | --------------------------------------------------- |
| 400    | Request ungültig (Body, Felder, `q`, Parameter)  | Text oder `{ "feld": ["…"] }`                                  | –                                                   |
| 404    | Ressource oder Spalte nicht gefunden             | `"Chart not found"` …                                          | –                                                   |
| 409    | Konflikt: Slug vergeben oder veraltete `version` | `{ "slug": ["Slug already exists."] }`, `{ "version": ["…"] }` | –                                                   |
| 422    | Abfrage semantisch ungültig                      | Text                                                           | `[{ message, error_type, level, extra? }]`          |
| 500    | Datenbank- oder unerwarteter Fehler              | Text                                                           | `GENERIC_DB_ENGINE_ERROR` / `GENERIC_BACKEND_ERROR` |
| 504    | Abfrage dauerte länger als `query.timeout`       | Text mit Referenz                                              | `BACKEND_TIMEOUT_ERROR`                             |

**`error_type` bei 422:**

| `error_type`                   | Auslöser (Beispiele)                                                                                       | `extra`                                                |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `INVALID_COLUMN_ERROR`         | Unbekannte Spalte in `columns`, `filters`, `granularity`, `orderby` oder in einer Ad-hoc-Metrik            | `{ "column": … }`                                      |
| `INVALID_METRIC_ERROR`         | Unbekannte gespeicherte Metrik, Aggregat nicht erlaubt, `SUM` auf Text, leeres Label                       | `{ "metric": … }` bei unbekannter gespeicherter Metrik |
| `INVALID_OPERATOR_ERROR`       | Unbekannter Filteroperator                                                                                 | –                                                      |
| `INVALID_TIME_GRAIN_ERROR`     | Unbekanntes Zeitraster (`P2D`)                                                                             | –                                                      |
| `INVALID_TIME_RANGE_ERROR`     | Zeitbereich außerhalb der Grammatik                                                                        | –                                                      |
| `INVALID_ORDERBY_ERROR`        | `orderby` kein Array von `[key, boolean]`, Rohdaten nach Metrik sortiert                                   | –                                                      |
| `DUPLICATE_METRIC_LABEL_ERROR` | Zwei Metriken mit demselben Label                                                                          | –                                                      |
| `INVALID_QUERY_ERROR`          | Alles Übrige: Struktur, `row_limit`, Werte passen nicht zum Spaltentyp, Spalte kollidiert mit Metrik-Label | –                                                      |

Beispiele vom Demo-Server:

```jsonc
// 400: POST /chart/data mit {"queries": []}
{
  "message": {
    "datasource": ["Missing datasource id."],
    "queries": ["At least one query required."],
    "result_format": ["Must be \"json\" or \"csv\"."],
    "result_type": ["Must be \"full\", \"samples\" or \"query\"."],
  },
}
```

```jsonc
// 404: GET /chart/999
{ "message": "Chart not found" }
```

```jsonc
// 422: Tippfehler in einer Spalte
{
  "message": "Unknown column \"regoin\" (columns)",
  "errors": [
    {
      "message": "Unknown column \"regoin\" (columns)",
      "error_type": "INVALID_COLUMN_ERROR",
      "level": "error",
      "extra": { "column": "regoin" },
    },
  ],
}
```

```jsonc
// 422: ungültiger Zeitbereich
{
  "message": "Invalid time range: \"yesterday-ish\"",
  "errors": [
    {
      "message": "Invalid time range: \"yesterday-ish\"",
      "error_type": "INVALID_TIME_RANGE_ERROR",
      "level": "error",
    },
  ],
}
```

Bei 500 `GENERIC_DB_ENGINE_ERROR` (z. B. ein fehlerhafter Metrik-Ausdruck) enthält `message` nur
`Database error (reference a1b2c3d4)`. Die Meldung der Datenbank steht mit derselben Referenz im Log;
`quasar-dashboard.expose-database-errors: true` gibt sie in der Entwicklung direkt zurück
([Kapitel 4.8](04-konfiguration.md#48-logging)). Dauert eine Abfrage länger als
`quasar-dashboard.query.timeout` (Standard 30 s), bricht der Server sie ab und antwortet mit 504
`BACKEND_TIMEOUT_ERROR` (`The query took too long and was cancelled (reference …).`).
`GENERIC_BACKEND_ERROR` verrät keine Details; der Stacktrace steht im Log. Die Fehlerbehandlung gilt nur für die Controller der Bibliothek, eigene Controller der Anwendung
bleiben unberührt.

## 5.4 Listen mit `?q=`

Alle Listen-Endpunkte nehmen einen optionalen Parameter `q`: URL-kodiertes JSON (bei Superset
Rison).

```json
{
  "filters": [{ "col": "viz_type", "opr": "eq", "value": "line" }],
  "order_column": "slice_name",
  "order_direction": "asc",
  "page": 0,
  "page_size": 5
}
```

```bash
curl -G http://localhost:8080/api/v1/chart/ --data-urlencode \
  'q={"filters":[{"col":"viz_type","opr":"eq","value":"line"}],"order_column":"slice_name","order_direction":"asc","page":0,"page_size":5}'
```

| Feld              | Regel                                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------- |
| `page`            | Ganzzahl ≥ 0, Standard `0` (nullbasiert)                                                           |
| `page_size`       | 1 bis 100, Standard 25                                                                             |
| `order_column`    | Sortierbares Feld der Ressource, sonst 400. Fehlt es, gilt die Standardsortierung.                 |
| `order_direction` | `asc` oder `desc`. Fehlt sie, gilt `asc` bei gesetzter `order_column`, sonst die Standardrichtung. |
| `filters`         | Array von `{ col, opr, value }`, alle Bedingungen mit UND verknüpft                                |

**Operatoren:**

| `opr`      | Bedeutung                                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------- |
| `eq`       | Gleich, Wert in den Feldtyp umgewandelt (`"3"` passt auf die Zahl 3). `null` passt auf nichts. |
| `neq`      | Ungleich; trifft auch Zeilen, deren Feld `NULL` ist                                            |
| `ct`       | Enthält, ohne Rücksicht auf Groß-/Kleinschreibung; `%` und `_` im Wert sind normale Zeichen    |
| `sw`       | Beginnt mit, ohne Rücksicht auf Groß-/Kleinschreibung                                          |
| `gt`, `lt` | Größer/kleiner; Zahlenfelder numerisch, alle anderen als Text nach Codepoints                  |
| `in`       | Wert ist ein Array; leeres Array passt auf nichts                                              |

Sortiert wird stabil: Texte ohne Rücksicht auf Groß-/Kleinschreibung, `NULL` am Ende, bei Gleichstand
nach `id` aufsteigend.

**Felder je Ressource:**

| Ressource   | Filterbar                                       | Sortierbar                                                                    | Standard            |
| ----------- | ----------------------------------------------- | ----------------------------------------------------------------------------- | ------------------- |
| `database`  | `database_name`, `backend`, `id`                | `database_name`, `id`                                                         | `database_name` asc |
| `dataset`   | `table_name`, `schema`, `database` (ID), `id`   | `table_name`, `schema`, `database` (Name), `changed_on`, `column_count`, `id` | `table_name` asc    |
| `chart`     | `slice_name`, `viz_type`, `datasource_id`, `id` | `slice_name`, `viz_type`, `datasource_id`, `changed_on`, `id`                 | `changed_on` desc   |
| `dashboard` | `dashboard_title`, `published`, `slug`, `id`    | `dashboard_title`, `changed_on`, `published`, `id`                            | `changed_on` desc   |

Fehler, alle 400: ungültiges JSON (`Invalid "q" parameter: not valid JSON`), unbekannter Operator oder
Filter ohne `col` (`{"filters": ["Invalid filter"]}`), nicht filterbares Feld, `page_size` außerhalb
1–100 (`{"page_size": ["Must be between 1 and 100"]}`).

## 5.5 Datenbanken

Logische Datenbanken sind über die API nur lesbar.

| Endpunkt             | Antwort                                |
| -------------------- | -------------------------------------- |
| `GET /database/`     | Liste `{ id, database_name, backend }` |
| `GET /database/{id}` | Einzelobjekt, 404 `Database not found` |

```json
{
  "count": 2,
  "ids": [1, 2],
  "result": [
    { "id": 1, "database_name": "analytics", "backend": "postgresql" },
    { "id": 2, "database_name": "warehouse", "backend": "duckdb" }
  ]
}
```

`backend` ist eine Information für die Oberfläche. Welcher SQL-Dialekt gilt, bestimmt die
tatsächliche `DataSource` ([Kapitel 8.1](08-erweitern.md#81-eigener-sql-dialekt)).

## 5.6 Datasets

| Endpunkt                                   | Antwort                                                          |
| ------------------------------------------ | ---------------------------------------------------------------- |
| `GET /dataset/`                            | Liste mit `column_count`, ohne Spalten und Metriken              |
| `GET /dataset/{id}`                        | Dataset mit `columns[]` und `metrics[]`, 404 `Dataset not found` |
| `GET /dataset/{id}/column/{column}/values` | Verschiedene Werte einer Spalte für Filter-Auswahllisten         |

**Dataset:**

| Feld            | Typ                     | Bedeutung                                        |
| --------------- | ----------------------- | ------------------------------------------------ |
| `id`            | Zahl                    | ID, Ziel von `datasource.id` und `datasource_id` |
| `table_name`    | Text                    | Tabelle (oder View) in der Analyse-DB            |
| `schema`        | Text \| `null`          | Schema der Tabelle                               |
| `database`      | `{ id, database_name }` | Logische Datenbank                               |
| `description`   | Text \| `null`          | Beschreibung für die Oberfläche                  |
| `main_dttm_col` | Text \| `null`          | Standard-Zeitspalte für `time_range`             |
| `columns`       | `DatasetColumn[]`       | In Registrierungsreihenfolge                     |
| `metrics`       | `DatasetMetric[]`       | Gespeicherte Metriken                            |
| `changed_on`    | ISO-8601                | Letzte Änderung                                  |

**`DatasetColumn`:** `id`, `column_name`, `verbose_name`, `type` (Datenbanktyp als Text),
`type_generic` (0 numerisch, 1 Text, 2 zeitlich, 3 boolesch), `is_dttm`, `groupby`, `filterable`,
`description`.

**`DatasetMetric`:** `id`, `metric_name`, `verbose_name`, `expression` (SQL), `d3format`,
`description`.

```jsonc
// GET /dataset/1 (gekürzt)
{
  "id": 1,
  "result": {
    "id": 1,
    "table_name": "sales",
    "schema": "public",
    "database": { "id": 1, "database_name": "analytics" },
    "description": "Orders of the last two years (one row per order line).",
    "main_dttm_col": "order_date",
    "columns": [
      {
        "id": 2,
        "column_name": "order_date",
        "verbose_name": null,
        "type": "TIMESTAMP",
        "type_generic": 2,
        "is_dttm": true,
        "groupby": true,
        "filterable": true,
        "description": null,
      },
      {
        "id": 3,
        "column_name": "region",
        "verbose_name": null,
        "type": "VARCHAR",
        "type_generic": 1,
        "is_dttm": false,
        "groupby": true,
        "filterable": true,
        "description": null,
      },
    ],
    "metrics": [
      {
        "id": 2,
        "metric_name": "total_revenue",
        "verbose_name": "Total revenue",
        "expression": "SUM(revenue)",
        "d3format": "€,.2f",
        "description": null,
      },
    ],
    "changed_on": "2026-06-29T12:00:00.000Z",
  },
}
```

### Werte einer Spalte

`GET /dataset/{id}/column/{column}/values?search=…&limit=…&filters=…`

| Parameter | Regel                                                                                                                              |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `search`  | Optional. Teilstring ohne Rücksicht auf Groß-/Kleinschreibung, `%`/`_` sind normale Zeichen                                        |
| `limit`   | Optional, 1 bis 10 000, Standard 1000. Sonst 400 `{"limit": ["Must be 1..10000"]}`                                                 |
| `filters` | Optional. URL-kodiertes JSON-Array von Filtern wie in `QueryObject.filters`; schränkt die Zeilen ein (kaskadierende native Filter) |

Antwort: verschiedene Werte ohne `NULL`, aufsteigend (Texte nach Codepoints), typgerecht (Zahlen,
Epoch-Millisekunden, Booleans). `count` ist die Zahl aller Treffer vor dem Limit. Unbekannte Spalte:
404 `Column not found`. Ungültige Filter: 400 (kein JSON-Array) bzw. 422 (wie bei Chart-Daten).
Für beide Anweisungen (Werte und Zählung) gilt `quasar-dashboard.query.timeout` wie für
Chart-Abfragen: Dauert eine länger, antwortet der Server mit 504 `BACKEND_TIMEOUT_ERROR`.

```bash
curl 'http://localhost:8080/api/v1/dataset/1/column/country/values?search=an&limit=3'
# {"result":["Canada","France","Germany"],"count":4}

curl -G 'http://localhost:8080/api/v1/dataset/1/column/country/values' \
  --data-urlencode 'filters=[{"col":"region","op":"==","val":"EMEA"}]'
# {"result":["France","Germany","Italy","Spain","United Kingdom"],"count":5}
```

## 5.7 Charts

| Endpunkt             | Antwort                                                     |
| -------------------- | ----------------------------------------------------------- |
| `GET /chart/`        | Liste vollständiger Charts                                  |
| `GET /chart/{id}`    | Einzelobjekt, 404 `Chart not found`                         |
| `POST /chart/`       | 201 + Einzelobjekt                                          |
| `PUT /chart/{id}`    | 200 + Einzelobjekt; nur gesendete Felder werden geändert    |
| `DELETE /chart/{id}` | `{"message":"OK"}`; entfernt den Chart aus allen Dashboards |

**Chart:**

| Feld              | Typ              | Schreibbar        | Regel                                                                      |
| ----------------- | ---------------- | ----------------- | -------------------------------------------------------------------------- |
| `id`              | Zahl             | –                 |                                                                            |
| `slice_name`      | Text             | ja                | Pflicht bei `POST`, 1–250 Zeichen, wird getrimmt                           |
| `description`     | Text \| `null`   | ja                | Text oder `null`                                                           |
| `viz_type`        | Text             | ja                | Pflicht bei `POST`, `^[a-z][a-z0-9_]{0,63}$`; auch eigene Typen erlaubt    |
| `datasource_id`   | Zahl             | ja                | Pflicht bei `POST`, Dataset muss existieren                                |
| `datasource_type` | `"table"`        | ja                | Pflicht bei `POST`, immer `"table"`                                        |
| `params`          | Objekt           | ja                | Pflicht bei `POST`. Die Bibliothek setzt `params.viz_type` auf `viz_type`. |
| `query_context`   | Objekt \| `null` | ja                | Die Abfrage des Charts; Grundlage für `GET /chart/{id}/data`               |
| `cache_timeout`   | Zahl \| `null`   | nein              | Im Vertrag vorhanden, derzeit ohne Wirkung                                 |
| `changed_on`      | ISO-8601         | –                 | Zeitpunkt des letzten Speicherns                                           |
| `version`         | Zahl             | nur `PUT`         | Optimistisches Sperren, siehe [5.2](#gleichzeitiges-bearbeiten-version)    |
| `dashboards`      | Zahl[]           | ja (`POST`/`PUT`) | Lesend: Dashboards, die den Chart enthalten. Schreibend: siehe unten.      |

**`dashboards` beim Schreiben ist additiv:** Der Chart wird unten an jedes genannte Dashboard angehängt,
in dem er noch nicht steckt (Breite 6 und Höhe 8 Rastereinheiten, bei `big_number` 3 × 4). Aus anderen
Dashboards wird er dabei nicht entfernt; das geschieht über `PUT /dashboard/{id}` mit neuem
`position_json`. Alle IDs müssen existieren, sonst 400.

`query_context` muss ein Objekt oder `null` sein. Nennt es eine `datasource.id`, muss diese mit
`datasource_id` übereinstimmen (bei `PUT` mit dem Wert nach dem Speichern), sonst 400
`{"query_context": ["datasource.id must equal datasource_id."]}`.

Validierungsfehler werden gesammelt und gemeinsam als 400 gemeldet:

```json
{
  "message": {
    "slice_name": ["Length must be between 1 and 250."],
    "datasource_id": ["Dataset does not exist."]
  }
}
```

**Anlegen** (vom Demo-Server):

```bash
curl -X POST http://localhost:8080/api/v1/chart/ -H 'Content-Type: application/json' -d '{
  "slice_name": "Revenue by region",
  "viz_type": "bar",
  "datasource_id": 1,
  "datasource_type": "table",
  "params": {"metrics": ["total_revenue"], "groupby": ["region"]},
  "query_context": {"datasource": {"id": 1, "type": "table"},
                    "queries": [{"columns": ["region"], "metrics": ["total_revenue"]}],
                    "result_format": "json", "result_type": "full"},
  "dashboards": [1]
}'
```

```jsonc
// 201 Created
{
  "id": 11,
  "result": {
    "id": 11,
    "slice_name": "Revenue by region",
    "description": null,
    "viz_type": "bar",
    "datasource_id": 1,
    "datasource_type": "table",
    "params": { "metrics": ["total_revenue"], "groupby": ["region"], "viz_type": "bar" },
    "query_context": { "datasource": { "id": 1, "type": "table" }, "queries": [ … ], "result_format": "json", "result_type": "full" },
    "cache_timeout": null,
    "changed_on": "2026-06-30T00:00:00.000Z",
    "version": 1,
    "dashboards": [1]
  }
}
```

Dashboard 1 enthält danach am Ende die Kachel `{"id": "chart-11", "type": "chart", "chartId": 11}` mit
dem Layout `{"i": "chart-11", "x": 0, "y": 36, "w": 6, "h": 8, "minW": 2, "minH": 2}`.

**Ändern** nur des Namens: `PUT /chart/11` mit `{"slice_name": "Revenue per region", "version": 1}`.
Alle anderen Felder bleiben, `version` ist danach 2.

**Löschen** entfernt den Chart samt Kacheln und Layout-Einträgen aus allen Dashboards, außerdem aus
`json_metadata.timed_refresh_immune_slices` und aus den `scope.excluded`-Listen der nativen Filter.
Alles geschieht in einer Transaktion.

## 5.8 Chart-Daten

| Endpunkt                                | Zweck                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| `POST /chart/data`                      | Beliebige Abfrage (`QueryContext` im Body)                                      |
| `GET /chart/{id}/data?format=json\|csv` | Gespeicherte Abfrage eines Charts (`query_context`); CSV-Dateiname = Chart-Name |

### `QueryContext` (Body von `POST /chart/data`)

| Feld            | Typ                                  | Regel                                                                                 |
| --------------- | ------------------------------------ | ------------------------------------------------------------------------------------- |
| `datasource`    | `{ "id": 1, "type": "table" }`       | Pflicht: `id` als Ganzzahl. Unbekanntes Dataset → 404 `Dataset not found`.            |
| `queries`       | `QueryObject[]`                      | Pflicht, 1 bis 100 (`query.max-queries-per-request`). Jedes ergibt ein `QueryResult`. |
| `result_format` | `"json"` \| `"csv"`                  | Pflicht. CSV exportiert nur die **erste** Abfrage.                                    |
| `result_type`   | `"full"` \| `"samples"` \| `"query"` | Pflicht, siehe unten                                                                  |
| `force`         | Boolean                              | Optional. `true` umgeht den Cache.                                                    |

Weitere Felder werden ignoriert.

### `QueryObject`

| Feld                  | Typ                                 | Standard        | Bedeutung                                                                                |
| --------------------- | ----------------------------------- | --------------- | ---------------------------------------------------------------------------------------- |
| `columns`             | Text[]                              | **Pflicht**     | Gruppierungsspalten bzw. Spalten der Rohdaten                                            |
| `metrics`             | (Text \| Ad-hoc-Metrik)[] \| `null` | `[]`            | Namen gespeicherter Metriken oder `SIMPLE`-Metriken. `null` = Rohdaten ohne Aggregation. |
| `filters`             | Filter[]                            | `[]`            | `{ col, op, val, isExtra? }`, mit UND verknüpft                                          |
| `granularity`         | Text                                | `main_dttm_col` | Zeitspalte, auf die `time_range` wirkt                                                   |
| `time_range`          | Text                                | `No filter`     | Zeitbereich, z. B. `Last week`, `2026-01-01 : 2026-04-01`                                |
| `time_grain`          | Text                                | –               | Zeitraster der ersten zeitlichen Spalte in `columns`: `PT1S` … `P1Y`                     |
| `orderby`             | `[key, ascending][]`                | `[]`            | `key`: Spalte, Metrik-Label oder Metrik-Objekt                                           |
| `row_limit`           | Zahl \| `null`                      | `null`          | 0 bis 50 000 (`query.max-row-limit`); `null` oder fehlend = dieses Maximum               |
| `row_offset`          | Zahl                                | `0`             | Übersprungene Zeilen                                                                     |
| `series_limit`        | Zahl                                | `0`             | Top-N-Serien (alle Spalten außer der ersten); `0` = alle                                 |
| `series_limit_metric` | Metrik                              | erste Metrik    | Rangfolge für `series_limit`                                                             |

**Ad-hoc-Metrik:**

```json
{
  "expressionType": "SIMPLE",
  "aggregate": "SUM",
  "column": { "column_name": "revenue" },
  "label": "Revenue"
}
```

`aggregate`: `COUNT`, `COUNT_DISTINCT`, `SUM`, `AVG`, `MIN`, `MAX`. `column: null` nur bei `COUNT`
(`COUNT(*)`). `label` ist Pflicht und wird zum Spaltennamen im Ergebnis.

**Filter-Operatoren:** `==`, `!=`, `>`, `<`, `>=`, `<=`, `LIKE`, `NOT LIKE`, `ILIKE`, `NOT ILIKE`,
`IS NULL`, `IS NOT NULL`, `IN`, `NOT IN`, `IS TRUE`, `IS FALSE`, `TEMPORAL_RANGE`. Semantik und
Typumwandlung: [Kapitel 6.6](06-query-engine.md#66-filter).

### `result_type`

| Wert      | Ergebnis                                                                                                                                                                     |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `full`    | Die Abfrage wie beschrieben                                                                                                                                                  |
| `samples` | Rohdaten des Datasets (alle Spalten, wenn `columns` leer ist oder Metriken angegeben sind), mit Filtern, Sortierung und Limit. `rowcount` = Gesamtzahl der passenden Zeilen. |
| `query`   | Nur das SQL in `query`, keine Ausführung (`data` leer, `rowcount` 0)                                                                                                         |

### `QueryResult`

| Feld                   | Typ                    | Bedeutung                                                                                                                         |
| ---------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `colnames`             | Text[]                 | Spalten, dann Metrik-Labels                                                                                                       |
| `coltypes`             | Zahl[]                 | `type_generic` je Spalte; Metriken `0`                                                                                            |
| `rowcount`             | Zahl                   | Zeilen in `data`; bei `samples` die Gesamtzahl                                                                                    |
| `data`                 | Objekt[]               | Eine Map je Zeile, Schlüssel = `colnames`                                                                                         |
| `applied_filters`      | `{ column }[]`         | Angewendete Filter inklusive Zeitbereich                                                                                          |
| `rejected_filters`     | `{ column, reason }[]` | Nicht angewendet: `not_in_datasource` (`isExtra`-Filter auf fremde Spalte), `no_temporal_column` (`__time_range` ohne Zeitspalte) |
| `from_dttm`, `to_dttm` | Zahl \| `null`         | Effektive Zeitgrenzen in Epoch-ms (Schnittmenge aller Zeitfilter)                                                                 |
| `query`                | Text                   | Ausgeführtes SQL mit eingesetzten Werten (nur zur Anzeige)                                                                        |
| `is_cached`            | Boolean                | Aus dem Cache                                                                                                                     |
| `queried_dttm`         | ISO-8601               | Zeitpunkt der Berechnung                                                                                                          |

**Werte in `data`:** Zeitwerte als Epoch-Millisekunden (UTC), ganze Zahlen als JSON-Ganzzahlen,
Dezimalzahlen auf 15 signifikante Stellen gerundet, Booleans als `true`/`false`, `NULL` als `null`.

### Beispiele

**Rohdaten mit Gesamtzahl** (`result_type: "samples"`):

```jsonc
// Request
{
  "datasource": { "id": 1, "type": "table" },
  "queries": [
    {
      "columns": [],
      "metrics": null,
      "filters": [{ "col": "country", "op": "==", "val": "Germany" }],
      "orderby": [["revenue", false]],
      "row_limit": 2,
    },
  ],
  "result_format": "json",
  "result_type": "samples",
}
```

```jsonc
// Response (gekürzt)
{
  "result": [{
    "colnames": ["order_id", "order_date", "region", "country", "product_line", "channel", "quantity", "unit_price", "revenue", "is_returned"],
    "coltypes": [0, 2, 1, 1, 1, 1, 0, 0, 0, 3],
    "rowcount": 329,
    "data": [
      { "order_id": 104720, "order_date": 1780021920000, "region": "EMEA", "country": "Germany",
        "product_line": "Classic Cars", "channel": "Retail", "quantity": 20, "unit_price": 133.22,
        "revenue": 2664.4, "is_returned": false },
      { "order_id": 100657, "order_date": 1731190860000, … }
    ],
    "applied_filters": [{ "column": "country" }],
    "query": "SELECT \"order_id\", … FROM \"public\".\"sales\" WHERE (\"country\" = 'Germany') ORDER BY \"revenue\" DESC NULLS LAST LIMIT 2",
    …
  }]
}
```

**Filter eines anderen Datasets** (`isExtra`): Ein nativer Filter auf `region` trifft ein Dataset ohne
diese Spalte. Er wird nicht angewendet, sondern gemeldet:

```json
"rejected_filters": [{ "column": "region", "reason": "not_in_datasource" }]
```

Ohne `isExtra: true` wäre derselbe Filter ein 422 `INVALID_COLUMN_ERROR`.

**Nur SQL** (`result_type: "query"`) für eine Zeitreihe mit Top-2-Serien: siehe
[Kapitel 6.12](06-query-engine.md#612-ein-vollständiges-beispiel).

### CSV

- `result_format: "csv"` liefert `text/csv; charset=utf-8` mit
  `Content-Disposition: attachment; filename="<table_name>.csv"`, bei `GET /chart/{id}/data?format=csv`
  mit dem Chart-Namen (`"Revenue per region.csv"`). Nicht-ASCII-Namen werden nach RFC 6266 kodiert
  (`filename*=UTF-8''…`).
- RFC 4180: Komma als Trenner, CRLF, Kopfzeile = `colnames`. Felder mit Komma, Anführungszeichen,
  Zeilenumbruch oder umgebenden Leerzeichen stehen in Anführungszeichen.
- Zeitwerte als ISO-8601 (`2026-06-30T00:00:00.000Z`), Zahlen ohne Exponent (`10000000` statt `1.0E7`).
- Nur die erste Abfrage des `QueryContext` wird exportiert.
- **Schutz vor Formel-Injektion:** Textzellen, die mit `=`, `+`, `-`, `@`, Tabulator oder
  Wagenrücklauf beginnen, bekommen ein führendes `'` (`'=HYPERLINK(…)`). Tabellenkalkulationen führen
  sie so nicht als Formel aus. Zahlen bleiben unverändert, auch negative.
- Steuerzeichen, Anführungszeichen und Backslashes werden aus dem Dateinamen entfernt.

### Gespeicherte Abfrage eines Charts

`GET /chart/{id}/data` führt das gespeicherte `query_context` aus. `result_format` wird durch
`format` (`json` oder `csv`, Standard `json`) ersetzt, ein fehlendes `result_type` durch `full`.
Die Abfrage läuft immer auf dem Dataset `datasource_id` des Charts, unabhängig davon, was in
`query_context.datasource` steht. Rechteprüfungen pro Dataset können sich also auf den Chart stützen.
Ohne gespeichertes `query_context` antwortet der Endpunkt mit 400
`Chart has no saved query context`, bei anderem `format` mit 400.

## 5.9 Dashboards

| Endpunkt                           | Antwort                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| `GET /dashboard/`                  | Liste ohne `position_json` und `json_metadata`                                 |
| `GET /dashboard/{idOrSlug}`        | Vollständiges Dashboard; numerisch = ID, sonst Slug. 404 `Dashboard not found` |
| `GET /dashboard/{idOrSlug}/charts` | `{ "result": [Chart, …] }` in Kachel-Reihenfolge                               |
| `POST /dashboard/`                 | 201 + Dashboard                                                                |
| `PUT /dashboard/{id}`              | 200 + Dashboard; nur gesendete Felder werden geändert                          |
| `PUT /dashboard/{id}/filters`      | Ersetzt nur `json_metadata.native_filter_configuration`                        |
| `DELETE /dashboard/{id}`           | `{"message":"OK"}`; die Charts bleiben erhalten                                |

**Dashboard:**

| Feld              | Typ            | Regel                                                                                         |
| ----------------- | -------------- | --------------------------------------------------------------------------------------------- |
| `dashboard_title` | Text           | Pflicht bei `POST`, 1–500 Zeichen, wird getrimmt                                              |
| `slug`            | Text \| `null` | `^[a-z0-9-]{1,255}$`, eindeutig (sonst 409)                                                   |
| `description`     | Text \| `null` |                                                                                               |
| `published`       | Boolean        | Standard `false`                                                                              |
| `css`             | Text \| `null` |                                                                                               |
| `position_json`   | Objekt         | Raster-Layout, siehe unten. Standard: leeres Raster mit 12 Spalten.                           |
| `json_metadata`   | Objekt         | Wird **flach zusammengeführt**: gesendete Schlüssel ersetzen vorhandene, andere bleiben.      |
| `charts`          | Zahl[]         | Abgeleitet: Chart-IDs der Kacheln in Reihenfolge, eindeutig                                   |
| `changed_on`      | ISO-8601       |                                                                                               |
| `version`         | Zahl           | Optimistisches Sperren, siehe [5.2](#gleichzeitiges-bearbeiten-version); nur bei `PUT` senden |

**`position_json`:**

```json
{
  "version": 1,
  "columns": 12,
  "rowHeight": 50,
  "items": [
    { "id": "chart-4", "type": "chart", "chartId": 4 },
    { "id": "note-1", "type": "markdown", "markdown": "## Umsatz" }
  ],
  "layout": [
    { "i": "chart-4", "x": 0, "y": 0, "w": 3, "h": 4 },
    { "i": "note-1", "x": 3, "y": 0, "w": 9, "h": 4 }
  ]
}
```

Geprüft wird: `version` = 1, `columns` 12 oder 24, `rowHeight` numerisch, jedes Item mit `id` und
`type` `chart` (mit numerischer `chartId`) oder `markdown` (mit Text), jeder Layout-Eintrag mit `i`
sowie `x`, `y` ≥ 0 und `w`, `h` ≥ 1. Zusätzliche Felder (`minW`, `minH` …) bleiben erhalten. Ob die
Chart-IDs existieren, wird **nicht** geprüft; `/charts` lässt fehlende Charts aus.

**`json_metadata`** (Standard beim Anlegen):

```json
{
  "refresh_frequency": 0,
  "native_filter_configuration": [],
  "color_scheme": null,
  "timed_refresh_immune_slices": []
}
```

`refresh_frequency` muss eine Ganzzahl ≥ 0 sein (Sekunden). Jeder Eintrag in
`native_filter_configuration` braucht `id`, `name`, `filterType` (Texte), `targets` (Array) und
`scope.excluded` (Array). Alle übrigen Felder des Filters speichert die Bibliothek unverändert.

**Beispiele vom Demo-Server:**

```jsonc
// POST /dashboard/ {"dashboard_title":"Team KPIs","slug":"team-kpis","published":true} → 201
{
  "id": 4,
  "result": {
    "id": 4,
    "dashboard_title": "Team KPIs",
    "slug": "team-kpis",
    "description": null,
    "published": true,
    "css": null,
    "position_json": { "version": 1, "columns": 12, "rowHeight": 50, "items": [], "layout": [] },
    "json_metadata": {
      "refresh_frequency": 0,
      "native_filter_configuration": [],
      "color_scheme": null,
      "timed_refresh_immune_slices": [],
    },
    "charts": [],
    "changed_on": "2026-06-30T00:00:00.000Z",
    "version": 1,
  },
}
```

```jsonc
// POST /dashboard/ {"dashboard_title":"Copy","slug":"sales-overview"} → 409
{ "message": { "slug": ["Slug already exists."] } }
```

```jsonc
// POST /dashboard/ {"dashboard_title":"","slug":"Bad Slug","json_metadata":{"refresh_frequency":-1}} → 400
{
  "message": {
    "dashboard_title": ["Length must be between 1 and 500."],
    "slug": ["Must match ^[a-z0-9-]{1,255}$."],
    "json_metadata": ["refresh_frequency must be an integer >= 0."],
  },
}
```

**Native Filter speichern:**

```bash
curl -X PUT http://localhost:8080/api/v1/dashboard/1/filters -H 'Content-Type: application/json' -d '{
  "native_filter_configuration": [{
    "id": "NATIVE_FILTER-region", "name": "Region", "filterType": "filter_select",
    "targets": [{"datasetId": 1, "column": {"name": "region"}}],
    "controlValues": {"multiSelect": true},
    "defaultDataMask": {"filterState": {"value": null}},
    "cascadeParentIds": [],
    "scope": {"rootPath": ["ROOT_ID"], "excluded": []}
  }],
  "version": 1
}'
```

`version` ist auch hier optional; der Endpunkt erhöht sie wie jedes andere Schreiben.

## 5.10 Statuscodes je Endpunkt

| Endpunkt                                                | 200/201 | 400 |   404   |        409        | 422 | 500 | 504 |
| ------------------------------------------------------- | :-----: | :-: | :-----: | :---------------: | :-: | :-: | :-: |
| `GET /database/`, `/dataset/`, `/chart/`, `/dashboard/` |    ✓    | `q` |         |                   |     |     |     |
| `GET /database/{id}`, `/dataset/{id}`, `/chart/{id}`    |    ✓    |     |    ✓    |                   |     |     |     |
| `GET /dataset/{id}/column/{column}/values`              |    ✓    |  ✓  |    ✓    |                   |  ✓  |  ✓  |  ✓  |
| `POST /chart/`                                          |   201   |  ✓  |         |                   |     |     |     |
| `PUT /chart/{id}`                                       |    ✓    |  ✓  |    ✓    |     `version`     |     |     |     |
| `DELETE /chart/{id}`, `/dashboard/{id}`                 |    ✓    |     |    ✓    |                   |     |     |     |
| `POST /chart/data`                                      |    ✓    |  ✓  | Dataset |                   |  ✓  |  ✓  |  ✓  |
| `GET /chart/{id}/data`                                  |    ✓    |  ✓  |    ✓    |                   |  ✓  |  ✓  |  ✓  |
| `GET /dashboard/{idOrSlug}`, `…/charts`                 |    ✓    |     |    ✓    |                   |     |     |     |
| `POST /dashboard/`                                      |   201   |  ✓  |         |      `slug`       |     |     |     |
| `PUT /dashboard/{id}`                                   |    ✓    |  ✓  |    ✓    | `slug`, `version` |     |     |     |
| `PUT /dashboard/{id}/filters`                           |    ✓    |  ✓  |    ✓    |     `version`     |     |     |     |

Jeder Endpunkt kann außerdem 500 `GENERIC_BACKEND_ERROR` liefern, etwa bei beschädigten
JSON-Dokumenten in der Datenbank. 401 und 403 kommen von der Sicherheitskonfiguration der
Anwendung.
