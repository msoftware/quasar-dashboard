# 11. Backend-Anbindung

Die Bibliothek ist reines Frontend. Sie braucht ein Backend, das den hier beschriebenen
**Superset-ähnlichen REST-Vertrag** erfüllt. Die Referenzimplementierung ist das Mock-Backend
(`packages/mock-backend`): Seine Handler und die Query-Engine (`engine/aggregate.ts`) zeigen jedes
Detail ausführbar. Die vollständige Endpunktliste steht in [Referenz › REST-API](referenz/rest-api.md).

## Optionen für die Anbindung

| Szenario                                   | Vorgehen                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| Java / Spring Boot                         | Fertige Bibliothek in [`backend/`](../../backend/README.md) einbinden (siehe unten)   |
| Eigenes Backend (z. B. Node, Java, Python) | Vertrag implementieren; Mock-Engine als Spezifikation und Testorakel nutzen           |
| Echtes Apache Superset                     | Proxy/Adapter: JSON ↔ Rison, JSON-Strings ↔ Objekte, Auth/CSRF ergänzen (siehe unten) |
| Andere BI-API                              | Adapter-Backend, das auf diesen Vertrag abbildet                                      |
| Prototyp ohne Backend                      | Mock-Backend im Browser ([Kapitel 12](12-mock-backend.md))                            |

## Allgemeine Regeln

- Basis-URL `{baseUrl}{apiPrefix}`, Standard `/api/v1`; JSON mit `application/json; charset=utf-8`.
- Keine Cookies, kein CSRF (Client: `credentials: 'omit'`); Auth über Header (siehe
  [Konfiguration](03-konfiguration.md#32-authentifizierung)). **CORS** muss bei anderem Origin die
  verwendeten Header (`Content-Type`, ggf. `Authorization`) erlauben.
- `params`, `position_json`, `json_metadata` und `query_context` sind **JSON-Objekte**, keine Strings.
- Einzelobjekt: `{ "id": 1, "result": { … } }`. POST/PUT liefern das **vollständige** Objekt.
- Liste: `{ "count": 42, "ids": [ … ], "result": [ … ] }` – `count` ist die Gesamtzahl vor der
  Paginierung.
- Zeitwerte in Ergebnissen: **Epoch-Millisekunden (UTC)**.

### Fehlerformat

Jeder Fehler hat ein Feld `message`. Bei 400, 404 und 409 ist es das einzige Feld: ein Text oder,
bei Feldfehlern (400, 409), ein Objekt mit Fehlerlisten je Feld:

```json
{ "message": "Dashboard not found" }
```

```json
{ "message": { "slug": ["Slug already exists."] } }
```

```json
{ "message": { "version": ["Dashboard was changed by someone else. Reload and try again."] } }
```

Bei 422, 500 und 504 ist `message` immer ein Text, dazu kommt `errors` mit dem Fehlertyp:

```json
{
  "message": "Column \"foo\" is not part of the dataset",
  "errors": [{ "message": "…", "error_type": "INVALID_COLUMN_ERROR", "level": "error" }]
}
```

| Status | Bedeutung                                                                | Körper                                       | Anzeige im Client                                                |
| ------ | ------------------------------------------------------------------------ | -------------------------------------------- | ---------------------------------------------------------------- |
| 400    | ungültiges `q` oder Payload                                              | `message` (Text oder Feldfehler)             | Validierungsmeldung                                              |
| 404    | nicht gefunden                                                           | `message` (Text)                             | „nicht gefunden“                                                 |
| 409    | Slug existiert bereits oder veraltete `version`                          | `message` (Feldfehler `slug` bzw. `version`) | Konfliktmeldung bzw. „Jemand anderes hat inzwischen gespeichert“ |
| 422    | semantisch ungültige Query (unbekannte Spalte/Metrik, falscher Operator) | `message` + `errors`                         | Fehlerkarte mit Server-Meldung                                   |
| 500    | Serverfehler                                                             | `message` + `errors`                         | „Serverfehler (500)“ + Retry                                     |
| 504    | Abfrage abgebrochen, weil sie zu lange lief (nur Spring-Boot-Backend)    | `message` + `errors`                         | „Serverfehler (504)“ + Retry                                     |

`error_type` bei 422: `INVALID_COLUMN_ERROR`, `INVALID_METRIC_ERROR`, `INVALID_OPERATOR_ERROR`,
`INVALID_TIME_GRAIN_ERROR`, `INVALID_TIME_RANGE_ERROR`, `INVALID_ORDERBY_ERROR`,
`DUPLICATE_METRIC_LABEL_ERROR` oder `INVALID_QUERY_ERROR`; bei 500 `GENERIC_DB_ENGINE_ERROR` (nur
Spring-Boot-Backend, `message` nennt nur eine Referenz ins Server-Log) oder `GENERIC_BACKEND_ERROR`;
bei 504 `BACKEND_TIMEOUT_ERROR`.

### Gleichzeitiges Bearbeiten

Charts und Dashboards haben eine `version` (Ganzzahl ab 1), die jedes Schreiben erhöht, auch
`PUT /dashboard/{id}/filters` und das Anhängen oder Entfernen eines Charts. Ein `PUT` darf die
Version mitsenden, auf der die Änderung beruht. Stimmt sie nicht mehr, schreibt der Server nichts und
antwortet mit 409 und dem Feldfehler `version`; eine `version`, die keine Ganzzahl ist, ergibt 400.
Ohne `version` prüft er nicht. Die Bibliothek sendet die Version beim Speichern im Chart-Builder, im
Bearbeitungsmodus und im Filterdialog und übernimmt die neue Version aus der Antwort.

## Listen (`?q=`)

`q` enthält URL-kodiertes JSON:

```json
{
  "filters": [{ "col": "slice_name", "opr": "ct", "value": "revenue" }],
  "order_column": "changed_on",
  "order_direction": "desc",
  "page": 0,
  "page_size": 25
}
```

| Ressource     | Filterbare Spalten (vom Client genutzt)                        | Sortierspalten                  |
| ------------- | -------------------------------------------------------------- | ------------------------------- |
| `/dataset/`   | `table_name` (`ct`), `database` (`eq`)                         | `table_name`, `changed_on`, …   |
| `/chart/`     | `slice_name` (`ct`), `viz_type` (`eq`), `datasource_id` (`eq`) | `slice_name`, `changed_on`, …   |
| `/dashboard/` | `dashboard_title` (`ct`), `published` (`eq`)                   | `dashboard_title`, `changed_on` |

`ct` = enthält (ohne Groß-/Kleinschreibung), `sw` = beginnt mit; `page` ist 0-basiert, `page_size`
max. 100.

## Ressourcen-Semantik

| Endpunkt                                                        | Erwartetes Verhalten                                                                                                                                                                            |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /dataset/`                                                 | Listeneinträge **ohne** `columns`/`metrics`, aber mit `column_count`                                                                                                                            |
| `GET /dataset/{id}/column/{col}/values?search=&limit=&filters=` | eindeutige Werte, aufsteigend sortiert, ohne `null`. `search`: enthält, ohne Groß-/Kleinschreibung. `filters`: optionales JSON-Array von `QueryFilter` (Kaskaden). Antwort `{ result, count }`. |
| `POST /chart/` mit `dashboards: [id]`                           | Chart anlegen **und** unten im jeweiligen Dashboard als Item mit Standardgröße anfügen                                                                                                          |
| `POST`/`PUT /chart/` mit `query_context`                        | `query_context` ist ein Objekt oder `null`; eine `datasource.id` darin muss `datasource_id` entsprechen (sonst 400)                                                                             |
| `GET /chart/{id}/data`                                          | führt das gespeicherte `query_context` aus, immer auf dem Dataset `datasource_id` des Charts                                                                                                    |
| `DELETE /chart/{id}`                                            | Chart löschen und aus allen Dashboards entfernen                                                                                                                                                |
| `GET /dashboard/{idOrSlug}`                                     | per ID oder Slug                                                                                                                                                                                |
| `GET /dashboard/{idOrSlug}/charts`                              | alle Charts des Dashboards (per ID **oder** Slug, wird parallel zum Dashboard geladen)                                                                                                          |
| `PUT /dashboard/{id}`                                           | vollständiges Layout + Metadaten + Eigenschaften                                                                                                                                                |
| `PUT /dashboard/{id}/filters`                                   | nur `native_filter_configuration` ersetzen                                                                                                                                                      |
| `DELETE /dashboard/{id}`                                        | Dashboard löschen, Charts bleiben                                                                                                                                                               |

Validierung: `slice_name` 1–250 Zeichen, `dashboard_title` 1–500, `slug` `^[a-z0-9-]{1,255}$` und
eindeutig (sonst 409).

## `POST /chart/data` – der Kern

### Request

```json
{
  "datasource": { "id": 1, "type": "table" },
  "queries": [
    {
      "columns": ["order_date", "region"],
      "metrics": [
        "total_revenue",
        {
          "expressionType": "SIMPLE",
          "aggregate": "SUM",
          "column": { "column_name": "revenue" },
          "label": "SUM(revenue)",
          "hasCustomLabel": false,
          "optionName": "metric_8f2c"
        }
      ],
      "filters": [{ "col": "region", "op": "IN", "val": ["EMEA", "APAC"] }],
      "granularity": "order_date",
      "time_range": "Last year",
      "time_grain": "P1M",
      "orderby": [["SUM(revenue)", false]],
      "row_limit": 1000,
      "series_limit": 5,
      "is_timeseries": true
    }
  ],
  "result_format": "json",
  "result_type": "full",
  "force": false
}
```

### Verarbeitung je Query (Reihenfolge)

1. **Zeitfilter:** Ist `time_range` ≠ `No filter`, wird auf `granularity` (sonst `main_dttm_col`) mit
   dem halboffenen Intervall `[since, until)` gefiltert. Ohne zeitliche Spalte → Eintrag in
   `rejected_filters` (`no_temporal_column`).
2. **Filter** (UND-verknüpft):
   - Gleichheit/Vergleich: `==`, `!=`, `>`, `<`, `>=`, `<=`
   - Mengen: `IN`, `NOT IN` (Werteliste)
   - Muster: `LIKE`, `NOT LIKE` (Platzhalter `%` und `_`), `ILIKE`, `NOT ILIKE` (ohne
     Groß-/Kleinschreibung)
   - NULL und Boolesch: `IS NULL`, `IS NOT NULL`, `IS TRUE`, `IS FALSE`
   - Zeit: `TEMPORAL_RANGE` (Wert ist ein Zeitbereichs-Ausdruck, Spalte muss zeitlich sein)
   - Unbekannte Operatoren oder Spalten → 422.
3. **Zeitkörnung:** Ist `time_grain` gesetzt, wird die erste zeitliche Spalte in `columns` auf den
   Beginn der Periode (UTC) abgeschnitten (`PT1S` … `P1Y`, Wochen beginnen montags).
4. **Gruppierung/Aggregation:** Nach `columns` gruppieren und die Metriken mit SQL-NULL-Semantik
   berechnen (`COUNT(*)` zählt Zeilen, `COUNT(col)` Nicht-NULL-Werte, `SUM/AVG/MIN/MAX` nur über Zahlen,
   leer → `null`). Ohne `columns` entsteht eine Gesamtzeile. `metrics: null` → **Rohzeilen** ohne
   Aggregation.
5. **Series-Limit:** Mit `series_limit` > 0 und Serienspalten (`columns[1..]`) bleiben nur die Top-N-
   Serien nach `series_limit_metric` (sonst erste Metrik). Die Rangmetrik wird über alle Zeilen der
   Serie berechnet, nicht als Summe der Einzelwerte. Bei gleichem Rang gewinnt der kleinere
   Serienwert (`NULL` zuletzt).
6. **Sortierung:** `orderby` mit Spaltennamen, Metrik-Labels oder Metrik-Objekten; Metriken, die nicht
   in `metrics` stehen, werden zusätzlich berechnet. NULL zuletzt. Ohne `orderby`: Gruppenschlüssel
   aufsteigend.
7. **Paginierung:** `row_offset`, dann `row_limit` (0 … 50000). Fehlt `row_limit` oder ist es `null`,
   gilt das Maximum 50000; ein Request trägt höchstens 100 Queries.

### Metriken auflösen

- **String** = `metric_name` einer gespeicherten Metrik des Datasets. Ihr `expression` (z. B.
  `SUM(revenue)`) ist serverseitig auszuwerten. Der Client sendet nie SQL.
- **Objekt** = Ad-hoc-Metrik `SIMPLE` mit `aggregate` und `column` (`null` nur für `COUNT(*)`).
  `SUM/AVG/MIN/MAX` nur auf numerischen Spalten (sonst 422).
- Das Ergebnis heißt wie das **Label** (`metric_name` bzw. `label`). Labels sind je Query eindeutig.

### `result_type`

| Wert      | Antwort                                                                                                                                            |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `full`    | aggregierte Daten; `rowcount` = Anzahl gelieferter Zeilen                                                                                          |
| `samples` | Rohzeilen mit den Filtern (Metriken werden ignoriert); `rowcount` = **Gesamtzahl** vor `row_limit`/`row_offset` (für die Paginierung der Vorschau) |
| `query`   | nur `query` (Pseudo-SQL), `data: []`                                                                                                               |

### Response

```json
{
  "result": [
    {
      "colnames": ["order_date", "region", "SUM(revenue)"],
      "coltypes": [2, 1, 0],
      "rowcount": 24,
      "data": [{ "order_date": 1735689600000, "region": "EMEA", "SUM(revenue)": 182340.5 }],
      "applied_filters": [{ "column": "region" }, { "column": "order_date" }],
      "rejected_filters": [],
      "from_dttm": 1704067200000,
      "to_dttm": 1735689600000,
      "query": "SELECT date_trunc('month', order_date) …",
      "is_cached": false,
      "queried_dttm": "2026-10-18T09:00:00Z"
    }
  ]
}
```

- `coltypes`: `0` numerisch, `1` Text, `2` zeitlich, `3` boolesch; Metriken sind `0`.
- Eine Antwort je Query, **in derselben Reihenfolge**. Pivot-Tabellen senden z. B. vier und mehr
  Queries.
- `force: true` umgeht einen Ergebnis-Cache; `is_cached` meldet Cache-Treffer.

### CSV (`result_format: "csv"`)

`text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="<name>.csv"`, RFC 4180
(Komma, CRLF, Kopfzeile = `colnames`), zeitliche Werte als ISO-8601. Bei mehreren Queries nur die
erste. Das UTF-8-BOM ergänzt der Client. Textzellen, die mit `=`, `+`, `-`, `@`, Tabulator oder CR
beginnen, bekommen ein führendes `'` (Schutz vor Formel-Injektion in Tabellenkalkulationen); Zahlen
bleiben unverändert. Steuerzeichen, `"` und `\` werden aus dem Dateinamen entfernt.

## Zeitbereiche

Die Grammatik ist in Client und Mock identisch (`mock-backend/src/shared/time-range.ts`):

| Ausdruck                                                         | Bedeutung (UTC, halboffen `[since, until)`)                                              |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `No filter` (auch leer/`null`)                                   | kein Zeitfilter                                                                          |
| `Last day\|week\|month\|quarter\|year`                           | bis heute 00:00, z. B. „Last week“ = `[heute−7 Tage, heute)`                             |
| `Last <n> <seconds\|minutes\|hours\|days\|weeks\|months\|years>` | n Einheiten zurück                                                                       |
| `Next <n> <unit>`                                                | n Einheiten voraus                                                                       |
| `<since> : <until>`                                              | Seiten: ISO-8601, `today`, `now`, `<n> <unit> ago`, `<n> <unit> later` oder leer (offen) |

Anker: Einheiten unter einem Tag beziehen sich auf `now`, alle anderen auf `today` (UTC-Mitternacht).
Beispiele: `2026-01-01 : 2026-04-01`, `30 days ago : now`, ` : 2025-12-31`.

> **Best Practice:** Verwende im Backend dieselbe Implementierung. Die Datei ist abhängigkeitsfrei und
> lässt sich übernehmen. Weichen Client-Vorschau und Server ab, verwirrt das Nutzer.

## Spring-Boot-Backend

[`backend/`](../../backend/README.md) enthält eine Spring-Boot-Bibliothek (Java 21, Spring Boot
4.1.1), die den kompletten Vertrag auf einer JDBC-Datenbank (PostgreSQL, H2) umsetzt: Die
Auto-Konfiguration registriert alle Endpunkte unter `quasar-dashboard.api-prefix`, legt die
Metadaten-Tabellen `qd_*` an und übersetzt jedes `QueryObject` in parametrisiertes SQL. Datasets
werden im Code registriert (`DatasetRepository.insert`), gespeicherte Metriken sind SQL der
Zieldatenbank.

| Modul                                          | Inhalt                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------ |
| `backend/quasar-dashboard-backend`             | Die Bibliothek: Auto-Konfiguration, Controller, Metadaten, SQL-Query-Engine    |
| `backend/quasar-dashboard-backend-sample-data` | Die Beispieldaten des Mock-Backends (4 Datasets, 10 Charts, 3 Dashboards)      |
| `backend/quasar-dashboard-backend-demo`        | Lauffähiger Demo-Server: Bibliothek plus Beispieldaten auf H2 oder PostgreSQL  |
| `backend/examples/reporting-service`           | Beispiel einer Host-Anwendung mit Flyway, JWT-Rollen, CORS und Dataset-Rechten |

Authentifizierung, die Auswahl der Datasets und die Datenbanken bestimmt die Host-Anwendung. Die
Bibliothek bringt dafür keine eigene Sicherheitsschicht mit.

### Die Demo-App gegen das Spring-Boot-Backend

```bash
cd backend && ./gradlew :quasar-dashboard-backend-demo:bootRun   # :8080, H2 mit den Beispieldaten
cd apps/demo && VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm quasar dev   # /api → :8080
```

In PowerShell:

```powershell
cd apps/demo
$env:VITE_MOCK_API = "false"; $env:QD_API_PROXY = "http://localhost:8080"; pnpm quasar dev
```

Der Dev-Server leitet alle Anfragen an `/api` an das Backend weiter, der Browser sieht nur einen
Origin. So braucht es keine CORS-Konfiguration, und der Port des Frontends spielt keine Rolle. Der
direkte Weg mit `VITE_API_BASE_URL=http://localhost:8080` funktioniert auch. Dann muss das Backend
den Origin des Frontends erlauben; der Demo-Server erlaubt nur Port 9000 (`localhost` und `127.0.0.1`). Läuft das
Frontend auf einem anderen Port, antwortet das Backend mit 403.

Die Ergebnisse stimmen mit der Mock-Engine überein (86 Orakel-Fälle auf H2 und PostgreSQL).
Einzige gewollte Abweichung: Bei gleichen Sortierwerten entscheiden die Gruppierungsspalten über
die Reihenfolge (ADR-026 in [`docs/DECISIONS.md`](../DECISIONS.md)).

### Weiterlesen im Backend-Handbuch

| Thema                                               | Kapitel                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------ |
| Demo-Server und erste Requests                      | [Schnellstart](../backend-handbuch/02-schnellstart.md)                   |
| In ein bestehendes Spring-Boot-Backend einbauen     | [Integrationsguide](../backend-handbuch/03-integrationsguide.md)         |
| Endpunkte mit Feldern, Fehlern und echten Antworten | [REST-API](../backend-handbuch/05-rest-api.md)                           |
| Wie aus einem `QueryObject` SQL wird                | [Query-Engine](../backend-handbuch/06-query-engine.md)                   |
| Weitere Datenbanken, Zugriffsrechte je Dataset      | [Erweitern](../backend-handbuch/08-erweitern.md)                         |
| Am Backend entwickeln: Gradle, Debugging, Dev-Proxy | [Am Backend entwickeln](../backend-handbuch/12-am-backend-entwickeln.md) |

## Anbindung an Apache Superset

Für ein echtes Superset ist ein schlanker Proxy nötig:

| Thema                                                       | Übersetzung                                                                                    |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `q`                                                         | JSON → Rison (Superset akzeptiert meist auch JSON)                                             |
| `params`, `position_json`, `json_metadata`, `query_context` | Objekte ↔ JSON-Strings                                                                         |
| `position_json`                                             | Raster-Layout (`items` + `layout`) ↔ Supersets Baum (`ROOT_ID`, `GRID_ID`, `ROW-…`, `CHART-…`) |
| Auth                                                        | Login/JWT und CSRF-Token im Proxy ergänzen                                                     |
| `/dashboard/{id}/filters`                                   | in `json_metadata.native_filter_configuration` übersetzen                                      |
| Ad-hoc-Metriken                                             | sind kompatibel (`expressionType: 'SIMPLE'`)                                                   |

## Gegen die Referenz testen

Das Mock-Backend lässt sich als **Testorakel** einsetzen: Dieselben `QueryObject`s an das eigene
Backend und an `executeQuery()` schicken und die Ergebnisse vergleichen. Das Spring-Boot-Backend macht
es so: Ein Exportskript speichert 86 Abfragen mit den Ergebnissen der Referenz-Engine, die
Java-Tests vergleichen Zeile für Zeile
([Backend-Handbuch, 9.2](../backend-handbuch/09-testen.md#92-orakel-tests)). Das Muster eignet sich
auch für eigene Backends in anderen Sprachen.

```ts
import { createDb, executeQuery } from '@jentsch/mock-backend'

const db = createDb()
const expected = executeQuery(db.datasets.get(1)!, db.rows(1), query, db.now())
```
