# 11. Fehlerbehebung und FAQ

## 11.1 Symptome, Ursachen, Lösungen

### Start und Konfiguration

| Symptom                                                                          | Ursache                                                                          | Lösung                                                                                                 |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `No SqlDialect for database "…" – register a … SqlDialect bean`                  | Die Datenbank ist weder PostgreSQL noch H2                                       | Eigenen Dialekt registrieren ([8.1](08-erweitern.md#81-eigener-sql-dialekt))                           |
| Alle Endpunkte 404                                                               | Auto-Konfiguration inaktiv: keine `DataSource`, `quasar-dashboard.enabled=false` | Mit `--debug` starten und im Condition Report nach `QuasarDashboardAutoConfiguration` suchen           |
| Endpunkte unter einem anderen Pfad                                               | `server.servlet.context-path` oder `api-prefix` gesetzt                          | URL = Context-Path + `api-prefix`; im Frontend `baseUrl`/`apiPrefix` angleichen                        |
| `Ambiguous mapping` beim Start                                                   | Eigener Controller belegt einen Pfad der Bibliothek                              | Eigene Endpunkte unter einem anderen Präfix ([8.5](08-erweitern.md#85-eigene-endpunkte-neben-der-api)) |
| Flyway läuft auf der falschen Datenbank, oder `spring.datasource` wird ignoriert | Zweite `DataSource` ohne `defaultCandidate = false`                              | [Integrationsguide, Schritt 3](03-integrationsguide.md#schritt-3-analysedaten-anbinden)                |
| Flyway meldet `checksum mismatch` nach einem Update                              | Eine bereits angewendete Migration wurde geändert                                | `V1__…` nie ändern; Schema-Änderungen als neue Migration                                               |
| `Table "QD_DATABASE" not found` (Registrierung oder erster Request)              | `initialize-schema: never`, aber keine Migration                                 | Schema-Migration anlegen oder `always`                                                                 |

### Zugriff aus dem Browser

| Symptom                                                        | Ursache                                                           | Lösung                                                                                  |
| -------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Jeder Request 401, auch ohne eigene Security-Konfiguration     | Spring Security im Klassenpfad sperrt standardmäßig alles         | Eigene `SecurityFilterChain` ([Schritt 5](03-integrationsguide.md#schritt-5-absichern)) |
| Browser: „CORS policy“, Preflight `OPTIONS` mit 401            | `.cors(Customizer.withDefaults())` fehlt in der Filterkette       | Ergänzen                                                                                |
| Browser: „CORS policy“, Preflight 403                          | Origin nicht in `allowed-origins` oder Header nicht erlaubt       | Origin exakt eintragen (Schema, Host, Port); eigene Header in `allowed-headers`         |
| Viewer sehen Dashboards, aber jede Chart-Abfrage endet mit 403 | `POST` pauschal nur für Editoren freigegeben                      | `POST /chart/data` für Leser erlauben                                                   |
| CSV-Download ohne sinnvollen Dateinamen                        | `Content-Disposition` nicht exponiert (eigene CORS-Konfiguration) | `Content-Disposition` in `exposedHeaders` aufnehmen                                     |

### Abfragen

| Symptom                                                                        | Ursache                                                                                                                          | Lösung                                                                                                                                                                                       |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 500 `Database error (reference a1b2c3d4)` ohne Details                         | Datenbankmeldungen werden standardmäßig nicht ausgeliefert                                                                       | Im Log nach `Query failed [a1b2c3d4]` suchen; in der Entwicklung `expose-database-errors: true`                                                                                              |
| 500 `GENERIC_DB_ENGINE_ERROR`: `Column "AMOUNT" not found` (H2)                | Metrik-Ausdruck ungequotet, Tabelle mit kleinen Namen                                                                            | `DATABASE_TO_LOWER=TRUE` in der H2-URL                                                                                                                                                       |
| Start scheitert: `Table "databasechangelog" already exists` (H2 mit Liquibase) | Liquibase setzt für H2 groß gespeicherte Namen voraus; mit `DATABASE_TO_LOWER` findet es seine Tabellen beim zweiten Start nicht | Klasse `LowerCaseH2Database` aus [`plain-spring-host`](../../backend/examples/plain-spring-host/README.md) samt Eintrag unter `META-INF/services` übernehmen; PostgreSQL ist nicht betroffen |
| 500 `GENERIC_DB_ENGINE_ERROR`: `column "Amount" does not exist` (PostgreSQL)   | `column_name` passt nicht exakt zur Schreibweise in der Datenbank                                                                | `column_name` exakt wie in der Datenbank registrieren                                                                                                                                        |
| 422 `INVALID_COLUMN_ERROR`, obwohl die Spalte in der Tabelle existiert         | Spalte nicht im Dataset registriert                                                                                              | Spalte ergänzen (Migration), Neustart oder `evictCache()`                                                                                                                                    |
| Werte um Stunden verschoben, Tage falsch zugeordnet                            | `timestamptz` mit Session-Zeitzone ≠ UTC                                                                                         | `connection-init-sql: SET TIME ZONE 'UTC'` oder `-Duser.timezone=UTC`                                                                                                                        |
| `Last week` liefert keine Zeilen                                               | „Jetzt“ liegt außerhalb der Daten (Demo-Daten enden 2026-06-30)                                                                  | `fixed-now` für Demo/Test; in Produktion Datenaktualität prüfen                                                                                                                              |
| Zeitbereich wirkt nicht, `rejected_filters` enthält `__time_range`             | Dataset ohne `main_dttm_col` und Abfrage ohne `granularity`                                                                      | `main_dttm_col` setzen                                                                                                                                                                       |
| Native Filter wirkt auf einen Chart nicht                                      | Chart-Dataset hat die Spalte nicht (`not_in_datasource`)                                                                         | Gewollt; sonst Spalte im Dataset ergänzen oder Filter-Scope anpassen                                                                                                                         |
| Neue Daten erscheinen erst nach Minuten                                        | Ergebnis-Cache (Standard 5 Minuten)                                                                                              | TTL senken, Refresh im Frontend (`force`), `ResultCache.clear()` nach ETL                                                                                                                    |
| Geänderte Dataset-Definition wirkt nicht                                       | Dataset-Cache                                                                                                                    | Neustart oder `DatasetRepository.evictCache()`                                                                                                                                               |
| Paginierte Rohdaten wiederholen oder überspringen Zeilen                       | Rohdaten ohne `orderby` haben keine feste Reihenfolge                                                                            | Nach einer eindeutigen Spalte sortieren                                                                                                                                                      |
| Höchstens 50 000 Zeilen, auch ohne `row_limit`                                 | `row_limit` ist auf 50 000 begrenzt (`query.max-row-limit`)                                                                      | Paginieren oder voraggregieren                                                                                                                                                               |
| 504 `BACKEND_TIMEOUT_ERROR`                                                    | Abfrage dauerte länger als `query.timeout` (Standard 30 s)                                                                       | SQL prüfen, Index oder Voraggregation; notfalls `query.timeout` erhöhen                                                                                                                      |
| 400 `At most 100 queries per request.`                                         | Zu viele `queries` in einem Request                                                                                              | Auf mehrere Requests verteilen oder `query.max-queries-per-request` anpassen                                                                                                                 |
| CSV-Zelle beginnt mit `'`                                                      | Schutz vor Formel-Injektion bei Text mit `=`, `+`, `-`, `@` am Anfang                                                            | Gewollt; Tabellenkalkulationen zeigen den Text, statt ihn als Formel auszuführen                                                                                                             |
| Langsame Charts                                                                | Fehlende Indizes, große Rohdaten                                                                                                 | SQL per `DEBUG`/`result_type: "query"`, `EXPLAIN ANALYZE`, Index, Voraggregation ([10.3](10-best-practices.md#103-performance))                                                              |

### Charts und Dashboards

| Symptom                                                                 | Ursache                                                 | Lösung                                                                                            |
| ----------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `GET /dashboard/2026` 404, obwohl der Slug `2026` existiert             | Rein numerische Werte werden als ID interpretiert       | Slugs mit mindestens einem Buchstaben oder Bindestrich                                            |
| 409 beim Speichern eines Dashboards, Feld `slug`                        | Slug von einem anderen Dashboard belegt                 | Anderen Slug wählen                                                                               |
| 409 beim Speichern, Feld `version`                                      | Jemand anderes hat inzwischen gespeichert               | Neu laden und die Änderung erneut vornehmen; Skripte senden `version` nicht oder lesen sie vorher |
| 400 `datasource.id must equal datasource_id.`                           | `query_context` nennt ein anderes Dataset als der Chart | Beides auf dasselbe Dataset setzen                                                                |
| Chart nach `POST /chart/` mit `dashboards` „nicht sichtbar“             | Er wird **unten** im Raster angehängt                   | Im Dashboard nach unten scrollen bzw. im Editor verschieben                                       |
| `GET /chart/{id}/data` antwortet 400 `Chart has no saved query context` | Chart ohne `query_context` gespeichert                  | Chart im Chart-Builder speichern; der Builder speichert `query_context` mit                       |
| Dataset löschen schlägt mit Fremdschlüsselfehler fehl                   | Charts verweisen per `datasource_id` darauf             | Erst die Charts löschen (API), dann das Dataset per SQL/Migration                                 |

## 11.2 Fehlersuche Schritt für Schritt

1. **Fehlerkörper lesen.** Bei 422 nennt `errors[0].error_type` die Kategorie, `extra` die Spalte oder
   Metrik. Bei 500 `GENERIC_DB_ENGINE_ERROR` nennt `message` eine Referenz; die Meldung der Datenbank
   steht mit dieser Referenz im Log.
2. **SQL ansehen.** Dieselbe Abfrage mit `"result_type": "query"` schicken. Das Feld `query` zeigt das
   SQL mit eingesetzten Werten, ohne es auszuführen.
3. **SQL direkt ausführen.** Das angezeigte SQL in einem Datenbank-Client gegen die Analyse-DB laufen
   lassen, mit demselben Benutzer wie die Anwendung.
4. **Log einschalten.** `logging.level.de.jentsch.quasardashboard.query.QueryExecutor=DEBUG` zeigt jedes
   ausgeführte Statement. Datenbankfehler stehen ohnehin als `WARN` von `ApiExceptionHandler` mit
   Stacktrace im Log.
5. **Mit der Referenz vergleichen.** Dieselbe Abfrage im Mock-Backend (Demo-App ohne
   `VITE_MOCK_API=false`) liefert das erwartete Ergebnis. Unterschiede außer der Reihenfolge bei
   Gleichstand sind Fehler, gern mit einem neuen Orakel-Fall melden.

## 11.3 FAQ

**Funktioniert die Bibliothek mit Spring Boot 3?**
Nein. Sie nutzt Jackson 3 und die modularen Starter von Spring Boot 4 (`spring-boot-starter-webmvc`).

**Funktioniert die Bibliothek ohne Spring Boot?**
Ja, in einer Anwendung mit Spring Framework 7. Die Auto-Konfiguration greift dann nicht; die Beans
werden von Hand verdrahtet und laufen in einem eigenen `DispatcherServlet`. Die Anleitung
[Integration in eine bestehende Anwendung ohne Spring Boot](../integration-bestehende-anwendung.md)
zeigt das Schritt für Schritt, auch für Anwendungen mit JPA, QueryDSL, CXF und Jetty.

**Welche Datenbanken werden unterstützt?**
PostgreSQL (ab 14) und H2 2.x eingebaut, weitere über einen eigenen Dialekt, sofern sie `NULLS LAST`,
`IS NOT DISTINCT FROM` und `LIMIT/OFFSET` oder ein Äquivalent beherrschen. DuckDB funktioniert mit dem
Dialekt aus [Kapitel 8.1](08-erweitern.md#81-eigener-sql-dialekt). MySQL und SQL Server bräuchten
Änderungen am Compiler.

**Können Metadaten und Analysedaten in verschiedenen Datenbanken liegen?**
Ja, das ist die Empfehlung: Metadaten in der primären `DataSource`, Analysedaten über den
`AnalyticsDataSourceProvider`. Die Metadaten selbst bleiben an die primäre `DataSource` gebunden.

**Verträgt sich die Bibliothek mit JPA in meiner Anwendung?**
Ja. Sie nutzt reines JDBC auf derselben `DataSource` und den Transaktionsmanager der Anwendung.

**Kann ich das Superset-Frontend damit betreiben?**
Nein. Der Vertrag ist Superset-ähnlich, weicht aber bewusst ab (JSON statt Rison, Objekte statt
JSON-Strings, eigenes Raster-Layout).

**Wie bilde ich Mandanten ab?**
Je Mandant eine logische Datenbank mit eigener Verbindung und eigenem Datenbankbenutzer, dazu
Dataset-Rechte vor der API ([8.4](08-erweitern.md#84-zugriffsregeln-je-dataset)). Bei strenger Trennung
von Dashboards und Charts: je Mandant eine eigene Instanz oder Metadaten-Datenbank.

**Warum sind Datasets nicht über die API anlegbar?**
Weil Datasets festlegen, welche Tabellen das Frontend abfragen darf. Das ist eine Entscheidung der
Anwendung, nicht der Nutzer, und gehört in Code oder Migrationen. So ist es auch in der Referenz.

**Muss das Frontend dieselbe Version haben?**
Frontend und Backend teilen den Vertrag `/api/v1`. Solange beide diesen Vertrag sprechen, sind sie
unabhängig versionierbar. Inkompatible Änderungen bekämen ein neues Präfix.
