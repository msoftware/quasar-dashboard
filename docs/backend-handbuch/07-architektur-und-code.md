# 7. Architektur und Code

Dieses Kapitel erklärt, wie der Code der Bibliothek arbeitet: welche Klasse was tut, wie die
wichtigsten Abläufe durch den Code laufen, welche Muster sich wiederholen und welche Annahmen der
Code trifft. Alle Pfade sind relativ zu
`backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/`.

Tiefer in die einzelnen Bausteine (Compiler, Wertabbildung, Cache, Transaktionen, Dialekte) geht
[Kapitel 13](13-implementierungsdetails.md). Die Begründungen der Entwurfsentscheidungen stehen in
[Kapitel 14](14-architekturentscheidungen.md).

## 7.1 Pakete und Klassen

### `autoconfigure`

| Klasse                             | Aufgabe                                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------------- |
| `QuasarDashboardAutoConfiguration` | Definiert alle Beans, importiert Controller und Fehlerbehandlung, registriert CORS |
| `QuasarDashboardProperties`        | `quasar-dashboard.*` mit den Unterklassen `Metadata`, `Cache`, `Cors`              |

### `web` – HTTP-Schicht

| Klasse                | Aufgabe                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `DatabaseController`  | `/database/`                                                                                                                               |
| `DatasetController`   | `/dataset/`, Spaltenwerte                                                                                                                  |
| `ChartController`     | `/chart/`, `/chart/data`, `/chart/{id}/data`; wählt anhand des `Outcome` JSON oder CSV                                                     |
| `DashboardController` | `/dashboard/`, `/charts`, `/filters`                                                                                                       |
| `RequestSupport`      | IDs parsen (ungültig → 404), Body als JSON lesen (→ 400), Listen-Hülle bauen, CSV-Antwort mit Headern                                      |
| `Responses`           | Records der Antwort-Hüllen: `Single`, `Page`, `Result`, `ColumnValues`, `Message`, `Error`, `ErrorItem`                                    |
| `ApiExceptionHandler` | `@RestControllerAdvice` nur für die vier Controller: `ApiException`, `QueryValidationException`, `DataAccessException`, `RuntimeException` |

Die Controller nehmen Bodies als `String` entgegen und parsen sie selbst
(`RequestSupport.body`). So entscheidet die Bibliothek über die Fehlermeldung bei ungültigem JSON,
unabhängig vom `Content-Type`.

### `service` – Fachlogik

| Klasse             | Aufgabe                                                                                                           |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `ChartDataService` | Prüft den `QueryContext`, lädt das Dataset, wählt Datenquelle und Dialekt, kompiliert, nutzt den Cache, führt aus |
| `ChartService`     | Validierung, Anlegen/Ändern/Löschen von Charts, Anhängen an Dashboards                                            |
| `DashboardService` | Validierung inkl. Slug-Konflikt, Anlegen/Ändern/Löschen, Filter, Chart anhängen/entfernen                         |
| `DatasetService`   | Datasets lesen, Spaltenwerte (`QueryCompiler.columnValues`)                                                       |

### `metadata` – Persistenz der Metadaten

| Klasse                      | Aufgabe                                                                                                                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `MetadataStore`             | `JdbcClient` auf die primäre `DataSource`; `page()` für Listen, `insert()` mit expliziter oder generierter ID, JSON lesen/schreiben |
| `DatabaseRepository`        | `qd_database`                                                                                                                       |
| `DatasetRepository`         | `qd_dataset`, `_column`, `_metric`; In-Memory-Cache der Details; Registrierungs-Records                                             |
| `ChartRepository`           | `qd_chart`; ergänzt `dashboards` aus `qd_dashboard_chart`                                                                           |
| `DashboardRepository`       | `qd_dashboard`; schreibt `qd_dashboard_chart` bei jedem Speichern neu                                                               |
| `MetadataSchemaInitializer` | Führt `schema.sql` beim Start aus (`InitializingBean`)                                                                              |
| `Timestamps`                | `Instant` ↔ UTC-`LocalDateTime` ↔ ISO-Text                                                                                          |

### `query`, `time`, `sql` – Query-Engine

| Klasse                                       | Aufgabe                                                                                                   |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `QueryObject`                                | Record mit Parser; `Metric` (sealed: `SavedMetric`, `AdhocMetric`), `Filter`, `OrderBy`                   |
| `QueryCompiler`                              | Validierung gegen das Dataset und SQL-Erzeugung; `columnValues` für Filterwerte                           |
| `CompiledQuery`                              | Ergebnis des Compilers: SQL, Ausgabespalten (auch versteckte), angewendete/abgelehnte Filter, Zeitgrenzen |
| `QueryExecutor`                              | Führt aus (`RowCallbackHandler`), liest Werte zeitzonenfest, rundet Zahlen                                |
| `QueryResult`                                | Antwort-Record einer Abfrage                                                                              |
| `ResultCache`                                | LRU + TTL, `synchronized`                                                                                 |
| `CsvWriter`                                  | RFC-4180-CSV                                                                                              |
| `TimeRange`, `TimeGrain`                     | Grammatik der Zeitbereiche (Port von `shared/time-range.ts`), Zeitraster-Codes                            |
| `SqlDialect`, `PostgresDialect`, `H2Dialect` | Datenbankspezifische Bausteine                                                                            |
| `SqlDialects`                                | Dialekt je `DataSource` (Produktname, gecacht)                                                            |
| `Sql`                                        | Record aus SQL-Text und Parametern; `Builder`; `display()` für die Anzeige                                |

### Weitere Pakete

| Paket / Klasse                           | Aufgabe                                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- |
| `list.ListQuery`                         | Parser für `?q=` mit Validierung                                                         |
| `list.ListSpec`                          | Whitelist filter- und sortierbarer Felder je Ressource, Übersetzung in SQL               |
| `dashboard.Positions`                    | Prüfen und Ändern von `position_json` und `json_metadata` (rein funktional)              |
| `datasource.AnalyticsDataSourceProvider` | Logische Datenbank → `DataSource`                                                        |
| `error.ApiException`                     | HTTP-Fehler mit Status und `message` (Text oder Feldfehler)                              |
| `error.QueryValidationException`         | 422 mit `error_type` und `extra`                                                         |
| `json.JsonNodes`                         | Null- und typsichere Zugriffe auf `JsonNode` (Jackson 3 wirft bei falschem Typ)          |
| `model.Models`                           | Ressourcen-Records (`Dataset`, `Chart`, `Dashboard` …) und die `type_generic`-Konstanten |

## 7.2 Abläufe im Code

### Start

```mermaid
sequenceDiagram
  participant Boot as Spring Boot
  participant AC as QuasarDashboardAutoConfiguration
  participant SI as MetadataSchemaInitializer
  participant DB as Metadaten-DB
  Boot->>Boot: DataSource, TransactionManager, JsonMapper
  Boot->>AC: Bedingungen erfüllt (DataSource, enabled)
  AC->>AC: Clock, Dialekte, SqlDialects, MetadataStore
  AC->>SI: afterPropertiesSet() (nur bei initialize-schema=always)
  SI->>DB: schema.sql (CREATE TABLE IF NOT EXISTS …)
  AC->>AC: Repositories, Provider, Cache, Executor, Services
  Boot->>Boot: Controller registrieren (Pfade mit api-prefix)
  Boot->>Boot: ApplicationRunner der Anwendung (z. B. Datasets registrieren)
```

Der Dialekt der Metadaten-DB wird erst beim ersten Zugriff ermittelt (eine Verbindung,
`DatabaseMetaData.getDatabaseProductName()`), danach je `DataSource` gecacht.

### `POST /chart/data`

1. `ChartController.data` → `RequestSupport.body` (400 bei ungültigem JSON) → `ChartDataService.run`.
2. `validate` sammelt Feldfehler (`datasource`, `queries`, `result_format`, `result_type`) → 400.
3. `DatasetRepository.find` (Cache) → 404 `Dataset not found`.
4. `AnalyticsDataSourceProvider.dataSource(dataset.database())` → `SqlDialects.forDataSource`.
5. Je Query: `QueryObject.parse` (Struktur, 422) → `QueryCompiler.compile` (Semantik, 422; SQL).
6. Cache-Schlüssel bilden; bei Treffer ohne `force` das gecachte Ergebnis mit `is_cached: true`.
7. Sonst `QueryExecutor.execute`: `JdbcClient` mit `RowCallbackHandler`, Werte über `value()`/`normalize()`;
   bei `samples` zusätzlich `COUNT(*)`.
8. `JsonOutcome` → `{"result": [...]}` bzw. `CsvOutcome` → `RequestSupport.csv` mit Dateiname.

### `POST /chart/` mit `dashboards`

```mermaid
sequenceDiagram
  participant CS as ChartService
  participant TX as TransactionTemplate
  participant CR as ChartRepository
  participant DS as DashboardService
  participant P as Positions
  participant DR as DashboardRepository
  CS->>CS: validate(body) → 400 mit allen Feldfehlern
  CS->>TX: execute
  TX->>CR: insert(ChartData) (params.viz_type = viz_type)
  loop je Dashboard-ID
    CS->>DS: appendChart(dashboardId, chart)
    DS->>P: appendChart(position, chartId, vizType)
    P-->>DS: neues position_json (unten angehängt)
    DS->>DR: update(...) → qd_dashboard_chart neu
  end
  CS->>CR: find(id) → Chart mit dashboards
```

### `DELETE /chart/{id}`

In einer Transaktion: `DashboardService.removeChart` findet alle Dashboards über
`qd_dashboard_chart` und entfernt Kacheln, Layout-Einträge, `timed_refresh_immune_slices`-Einträge und
Filter-Ausschlüsse (`Positions.removeChart`, `removeChartFromMetadata`). Danach löscht
`ChartRepository.delete` Verknüpfungen und Chart.

### `PUT /dashboard/{id}`

`get(id)` (404) → `validate(body, partial = true, selfId)` → Feldfehler (400), danach Slug-Prüfung
gegen andere Dashboards (409) → in der Transaktion: Felder übernehmen, die im Body **vorhanden** sind
(`JsonNodes.has`), `json_metadata` mit `Positions.mergeMetadata` flach zusammenführen →
`DashboardRepository.update` schreibt Zeile und Verknüpfungstabelle.

### Listen

`ListQuery.parse(q)` (400) → `Repository.list` → `MetadataStore.page(spec, query, select, rowMapper)`:
`ListSpec.where` baut parametrisierte Bedingungen nur für erlaubte Felder, `ListSpec.orderBy` die
stabile Sortierung. Zwei Statements: `COUNT(*)` und die Seite mit `LIMIT/OFFSET`.

## 7.3 Code-Idiome

- **Records überall:** Ressourcen, Antworten, Abfragen und Zwischenergebnisse sind unveränderliche
  Records. Kein Lombok, keine JPA-Entities.
- **`JsonNode` statt DTO-Binding für Requests:** Der Vertrag verlangt Teil-Updates („nur gesendete
  Felder ändern“), Superset-Fehlermeldungen pro Feld und das Durchreichen freier JSON-Dokumente.
  `JsonNodes.has` unterscheidet „Feld fehlt“ von „Feld ist `null`“. Ein DTO kann das nicht.
- **`JsonNodes`-Helfer:** Jackson 3 wirft bei `stringValue()` auf einem Nicht-Text. Die Helfer liefern
  stattdessen `Optional`s und behandeln `null`/fehlend einheitlich. Bei direktem `JsonNode`-Zugriff in
  neuem Code also immer die Helfer verwenden.
- **`Sql`-Record mit `Builder`:** Text und Parameter wandern immer gemeinsam. Bedingungen werden als
  `Sql` erzeugt und zusammengesetzt, nie per String-Verkettung mit Werten.
- **Versiegelte Typen und Pattern Matching:** `Metric` (`SavedMetric | AdhocMetric`) und
  `ChartDataService.Outcome` (`JsonOutcome | CsvOutcome`) werden mit `switch`/`instanceof`-Patterns
  verarbeitet. Der Compiler meldet fehlende Fälle.
- **Fehler als Ausnahmen:** Services werfen `ApiException.badRequest/notFound/conflict` oder
  `QueryValidationException`. Die HTTP-Abbildung geschieht ausschließlich in `ApiExceptionHandler`.
- **`TransactionTemplate` statt `@Transactional`:** Die Beans entstehen in `@Bean`-Methoden der
  Auto-Konfiguration. Explizite Transaktionen funktionieren unabhängig von Proxy-Einstellungen der
  Anwendung und machen die Transaktionsgrenze im Code sichtbar.
- **Benannte Beans mit `@Qualifier`:** Uhr, `JsonMapper` und `TransactionTemplate` werden per Name
  injiziert, damit gleichartige Beans der Anwendung nicht versehentlich greifen.
- **Konventionen:** Java 21, Kompilierung mit `-Xlint:all -Werror`, Kommentare und Bezeichner auf
  Englisch, JavaDoc an öffentlichen Typen, keine Wildcard-Imports.

## 7.4 Invarianten

| Invariante                                                                   | Wer sie hält                                                        |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| SQL enthält Bezeichner nur aus den Metadaten, Werte nur als Parameter        | `QueryCompiler`, `ListSpec`                                         |
| `qd_dashboard_chart` = Chart-Kacheln von `position_json`                     | `DashboardRepository.insert/update` (`replaceLinks`)                |
| `params.viz_type` = `viz_type`                                               | `ChartService.withVizType`                                          |
| Dataset-Cache ist aktuell                                                    | Schreiben nur über `DatasetRepository.insert`, sonst `evictCache()` |
| JSON-Dokumente sind in der API Objekte, in der DB Text                       | `MetadataStore.readJson/writeJson`                                  |
| Zeit ist UTC: gespeichert als UTC-Wandzeit, ausgegeben als ISO bzw. Epoch-ms | `Timestamps`, `QueryExecutor`, `QueryCompiler.utc`                  |
| Schreibende Mehrschritt-Operationen sind atomar                              | `TransactionTemplate` in `ChartService`/`DashboardService`          |
| Ergebnisse = Referenz-Engine (bis auf die Reihenfolge bei Gleichstand)       | Orakel-Tests                                                        |
| Die Fehlerbehandlung berührt nur die Controller der Bibliothek               | `@RestControllerAdvice(assignableTypes = …)`                        |

## 7.5 Wo ändere ich was?

| Vorhaben                                | Stellen                                                                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Neuer Filteroperator                    | `QueryCompiler.OPERATORS` + `condition()`; Frontend und Mock-Backend (Vertrag!); Orakel-Fälle exportieren                   |
| Neues Ad-hoc-Aggregat                   | `QueryCompiler.AGGREGATES`/`NUMERIC_ONLY` + `resolve()`; Vertrag und Mock-Backend                                           |
| Neues Zeitraster                        | `TimeGrain` + `timeGrain()` in jedem Dialekt; Vertrag                                                                       |
| Zeitbereichs-Grammatik                  | `TimeRange` **und** `packages/mock-backend/src/shared/time-range.ts` identisch halten; `TimeRangeTest`                      |
| Neues Feld an Chart oder Dashboard      | `schema.sql` (+ Migrationshinweis im CHANGELOG), `Models`, Repository (`SELECT`, `insert`, `update`), Service-Validierung   |
| Neuer Listenfilter oder neue Sortierung | `LIST`-Spezifikation im Repository (`ListSpec`)                                                                             |
| Neuer Endpunkt                          | Controller in `web`, Logik in einen Service, Controller in `@Import` und in `ApiExceptionHandler.assignableTypes` eintragen |
| Neue Datenbank                          | Eigener `SqlDialect` ([Kapitel 8.1](08-erweitern.md#81-eigener-sql-dialekt))                                                |
| Fehlermeldung oder `error_type`         | `QueryValidationException` (Konstanten), Werfer im Compiler                                                                 |
| Wertedarstellung im Ergebnis            | `QueryExecutor.value/normalize/number`; Auswirkung auf die Orakel-Tests prüfen                                              |

## 7.6 Bekannte Grenzen

| Grenze                                                                                    | Auswirkung und Umgang                                                                                                                                         |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Der Compiler erzeugt immer `NULLS LAST`, `IS NOT DISTINCT FROM`, `LIMIT/OFFSET` (Default) | Datenbanken ohne diese Syntax (MySQL, SQL Server) brauchen mehr als einen Dialekt                                                                             |
| Gespeicherte Metriken sind ungequotetes SQL                                               | Spaltennamen müssen zur Groß-/Kleinschreibung der Datenbank passen (H2: `DATABASE_TO_LOWER`)                                                                  |
| `timestamptz` hängt von der Session-Zeitzone ab                                           | Session in UTC betreiben ([Integrationsguide, Schritt 3](03-integrationsguide.md#schritt-3-analysedaten-anbinden))                                            |
| Kein Endpunkt und keine Methode zum Ändern von Datasets                                   | Migrationen oder gezieltes SQL + `evictCache()`                                                                                                               |
| Keine Rechte je Dataset                                                                   | Muster in [Kapitel 8.4](08-erweitern.md#84-zugriffsregeln-je-dataset)                                                                                         |
| `cache_timeout` von Charts ohne Wirkung                                                   | Globale TTL                                                                                                                                                   |
| Mit `fixed-now` steht die Uhr des Caches still                                            | Einträge laufen nicht über die TTL ab, nur über die LRU-Grenze; `fixed-now` nur für Demo und Tests ([13.6](13-implementierungsdetails.md#136-ergebnis-cache)) |
| Validierung vor der Transaktion                                                           | Zwei gleichzeitige Requests mit demselben neuen Slug: der zweite erhält 500 statt 409 ([13.9](13-implementierungsdetails.md#139-schreibende-abläufe))         |
| Cache-Schlüssel hängt an der JSON-Feldreihenfolge                                         | Unkritisch, das Frontend serialisiert deterministisch                                                                                                         |
| Chart-IDs in `position_json` werden nicht auf Existenz geprüft                            | `/charts` lässt fehlende aus; das Frontend erhält für diese Kachel keinen Chart                                                                               |
| Slugs nur aus Ziffern (`2026`) sind per Slug nicht abrufbar                               | `GET /dashboard/2026` sucht die ID 2026; solche Slugs vermeiden                                                                                               |
| `ResultCache` ist global synchronisiert                                                   | Für übliche Last ausreichend; bei sehr vielen parallelen Treffern einen eigenen Cache erwägen                                                                 |
| `SqlDialects` cacht je `DataSource`-Instanz                                               | Der Provider muss stabile Instanzen liefern, keine neuen Pools pro Aufruf                                                                                     |
