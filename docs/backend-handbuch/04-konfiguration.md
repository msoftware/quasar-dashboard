# 4. Konfiguration

## 4.1 Properties

Alle Einstellungen liegen unter dem Präfix `quasar-dashboard` (Klasse
`QuasarDashboardProperties`). Dank des Configuration Processors bieten IDEs Vervollständigung und
Beschreibungen an.

| Property                                         | Typ                | Standard                              | Bedeutung                                                                                                                                                                                             |
| ------------------------------------------------ | ------------------ | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quasar-dashboard.enabled`                       | `boolean`          | `true`                                | Schaltet die gesamte Auto-Konfiguration ab (keine Beans, keine Endpunkte).                                                                                                                            |
| `quasar-dashboard.api-prefix`                    | `String`           | `/api/v1`                             | Pfadpräfix aller Endpunkte; entspricht `apiPrefix` im Frontend. Gilt auch für das CORS-Mapping.                                                                                                       |
| `quasar-dashboard.fixed-now`                     | `Instant`          | leer (Systemuhr, UTC)                 | Fester Zeitpunkt für relative Zeitbereiche **und** für `changed_on` beim Speichern. Nur für Demos/Tests.                                                                                              |
| `quasar-dashboard.metadata.initialize-schema`    | `always` / `never` | `always`                              | `always`: `schema.sql` bei jedem Start (idempotent). `never`: Schema per Flyway/Liquibase.                                                                                                            |
| `quasar-dashboard.cache.time-to-live`            | `Duration`         | `5m`                                  | Lebensdauer gecachter Abfrageergebnisse; `0` schaltet den Cache ab.                                                                                                                                   |
| `quasar-dashboard.cache.max-entries`             | `int`              | `500`                                 | Höchstzahl gecachter Ergebnisse (LRU-Verdrängung).                                                                                                                                                    |
| `quasar-dashboard.cache.max-rows-per-entry`      | `int`              | `10000`                               | Ergebnisse mit mehr Zeilen werden nicht gecacht, damit große Exporte den Speicher nicht füllen.                                                                                                       |
| `quasar-dashboard.query.max-row-limit`           | `int`              | `50000`                               | Obergrenze für `row_limit`; gilt auch, wenn `row_limit` fehlt oder `null` ist. Erlaubt: 1 bis 50 000.                                                                                                 |
| `quasar-dashboard.query.max-queries-per-request` | `int`              | `100`                                 | Höchstzahl der `queries` in einem `POST /chart/data`; mehr ergibt 400.                                                                                                                                |
| `quasar-dashboard.query.timeout`                 | `Duration`         | `30s`                                 | Zeitlimit je SQL-Anweisung auf den Analysedaten: Chart-Abfragen und die Wertelisten der Filter (auf ganze Sekunden aufgerundet), danach 504 `BACKEND_TIMEOUT_ERROR`. `0` = kein Limit der Bibliothek. |
| `quasar-dashboard.expose-database-errors`        | `boolean`          | `false`                               | `true`: Meldung der Datenbank in der Antwort (Entwicklung). `false`: nur `Database error (reference …)`, die Meldung steht im Log.                                                                    |
| `quasar-dashboard.cors.allowed-origins`          | `List<String>`     | leer                                  | Erlaubte Origins (`https://bi.example.com`). Leer = kein CORS-Mapping.                                                                                                                                |
| `quasar-dashboard.cors.allowed-headers`          | `List<String>`     | `Content-Type, Authorization, Accept` | In CORS-Requests erlaubte Header. Eigene Header (z. B. `X-Tenant`) hier ergänzen.                                                                                                                     |

Ein vollständiges Beispiel:

```yaml
quasar-dashboard:
  enabled: true
  api-prefix: /api/v1
  # fixed-now: 2026-06-30T00:00:00Z   # nur Demo/Test
  metadata:
    initialize-schema: never
  cache:
    time-to-live: 2m
    max-entries: 1000
    max-rows-per-entry: 10000
  query:
    max-row-limit: 20000
    max-queries-per-request: 50
    timeout: 15s
  # expose-database-errors: true       # nur Entwicklung
  cors:
    allowed-origins: https://bi.example.com, https://bi-staging.example.com
    allowed-headers: Content-Type, Authorization, X-Tenant
```

Weitere relevante Einstellungen kommen aus Spring Boot selbst: `spring.datasource.*` (Metadaten-DB),
`spring.jackson.*` (wirkt auch auf die API, siehe [4.6](#46-jackson)), `logging.level.*` und
`server.servlet.context-path` (wird vor `api-prefix` gesetzt).

## 4.2 Wann die Auto-Konfiguration greift

`QuasarDashboardAutoConfiguration` ist in
`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` registriert und
wird aktiv, wenn **alle** Bedingungen erfüllt sind:

| Bedingung                                                                   | Bedeutung                                                      |
| --------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `@ConditionalOnClass({DataSource, WebMvcConfigurer})`                       | JDBC und Spring MVC im Klassenpfad (bringt die Bibliothek mit) |
| `@ConditionalOnBean(DataSource.class)`                                      | Die Anwendung hat eine `DataSource`                            |
| `@ConditionalOnProperty("quasar-dashboard.enabled", matchIfMissing = true)` | Nicht abgeschaltet                                             |

Sie läuft **nach** `DataSourceAutoConfiguration`, `DataSourceTransactionManagerAutoConfiguration` und
`JacksonAutoConfiguration`. Dadurch findet sie die `DataSource`, den Transaktionsmanager und den
`JsonMapper` der Anwendung vor und übernimmt sie.

## 4.3 Beans

Alle Beans haben den Namenspräfix `quasarDashboard`, damit sie nicht mit Beans der Anwendung
kollidieren.

| Bean-Name                            | Typ                           | Ersetzbar                                      | Aufgabe                                                                          |
| ------------------------------------ | ----------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------- |
| `quasarDashboardClock`               | `Clock`                       | ja, gleichnamige Bean                          | „Jetzt“ für Zeitbereiche, `changed_on`, `queried_dttm`                           |
| `quasarDashboardPostgresDialect`     | `PostgresDialect`             | –                                              | Dialekt PostgreSQL                                                               |
| `quasarDashboardH2Dialect`           | `H2Dialect`                   | –                                              | Dialekt H2                                                                       |
| `quasarDashboardSqlDialects`         | `SqlDialects`                 | ja, eigene `SqlDialects`-Bean                  | Wählt den Dialekt je `DataSource` anhand des Produktnamens                       |
| `quasarDashboardJsonMapper`          | `JsonMapper`                  | ja, gleichnamige Bean                          | JSON lesen/schreiben (der `JsonMapper` der Anwendung, sonst ein eigener)         |
| `quasarDashboardMetadataStore`       | `MetadataStore`               | ja, eigene `MetadataStore`-Bean                | JDBC-Zugriff auf `qd_*`, Listen, Inserts, JSON-Spalten                           |
| `quasarDashboardSchemaInitializer`   | `MetadataSchemaInitializer`   | per `initialize-schema: never` abschaltbar     | Führt `schema.sql` beim Start aus                                                |
| `quasarDashboardDatabaseRepository`  | `DatabaseRepository`          | –                                              | `qd_database`                                                                    |
| `quasarDashboardDatasetRepository`   | `DatasetRepository`           | –                                              | `qd_dataset*` mit Cache                                                          |
| `quasarDashboardChartRepository`     | `ChartRepository`             | –                                              | `qd_chart`, Dashboard-Verknüpfungen                                              |
| `quasarDashboardDashboardRepository` | `DashboardRepository`         | –                                              | `qd_dashboard`, `qd_dashboard_chart`                                             |
| `quasarDashboardDataSourceProvider`  | `AnalyticsDataSourceProvider` | ja, eigene Bean dieses Typs                    | Logische Datenbank → `DataSource` (Standard: primäre `DataSource`)               |
| `quasarDashboardTransactionTemplate` | `TransactionTemplate`         | –                                              | Transaktionen der Services (über den `PlatformTransactionManager` der Anwendung) |
| `quasarDashboardResultCache`         | `ResultCache`                 | –                                              | Ergebnis-Cache                                                                   |
| `quasarDashboardQueryExecutor`       | `QueryExecutor`               | –                                              | SQL ausführen, Werte normalisieren                                               |
| `quasarDashboardDatasetService` usw. | Services                      | –                                              | Fachlogik der Endpunkte                                                          |
| `quasarDashboardCors`                | `WebMvcConfigurer`            | nur aktiv, wenn `cors.allowed-origins` gesetzt | CORS-Mapping für `{api-prefix}/**`                                               |

Dazu kommen die Controller (`DatabaseController`, `DatasetController`, `ChartController`,
`DashboardController`) und `ApiExceptionHandler`, importiert per `@Import`.

Die Repositories und Services sind **öffentliche Klassen** und dürfen in eigenem Code injiziert
werden, etwa zur Registrierung von Datasets oder für eigene Endpunkte (siehe
[Kapitel 8.3](08-erweitern.md#83-die-engine-in-eigenem-code-nutzen)).

## 4.4 Beans ersetzen

**Eigene Uhr**, z. B. für Tests mit wechselnder Zeit:

```java
@Bean
Clock quasarDashboardClock() {
    return Clock.fixed(Instant.parse("2026-06-30T12:00:00Z"), ZoneOffset.UTC);
}
```

Der Name muss `quasarDashboardClock` lauten. Die Bibliothek injiziert per `@Qualifier`, damit eine
eventuell vorhandene `Clock`-Bean der Anwendung nicht ungewollt greift. Die Lebensdauer der
Cache-Einträge misst der Ergebnis-Cache dagegen immer mit der Systemuhr, eine feste Uhr hält ihn also
nicht an.

**Eigenes Datenquellen-Routing:** eine Bean vom Typ `AnalyticsDataSourceProvider`
([Integrationsguide, Schritt 3](03-integrationsguide.md#schritt-3-analysedaten-anbinden)).

**Zusätzlicher SQL-Dialekt:** eine Bean vom Typ `SqlDialect`. Sie wird automatisch in `SqlDialects`
aufgenommen. Mit `@Order` legst du die Reihenfolge fest: Der erste Dialekt, dessen `supports(…)`
zutrifft, gewinnt. Die eingebauten Dialekte haben keine Order und kommen damit zuletzt
([Kapitel 8.1](08-erweitern.md#81-eigener-sql-dialekt)).

**Transaktionen:** Die Bibliothek nutzt den `PlatformTransactionManager` der Anwendung, falls einer
existiert, sonst einen `DataSourceTransactionManager` für die primäre `DataSource`. Bei JPA-Anwendungen
ist das der `JpaTransactionManager`; das funktioniert, weil beide dieselbe `DataSource` nutzen.

## 4.5 CORS

Mit gesetzten `allowed-origins` registriert die Bibliothek ein Mapping für `{api-prefix}/**`:

| Eigenschaft           | Wert                                                      |
| --------------------- | --------------------------------------------------------- |
| Erlaubte Methoden     | `GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`                 |
| Erlaubte Header       | `quasar-dashboard.cors.allowed-headers`                   |
| Exponierte Header     | `Content-Disposition` (Dateiname des CSV-Exports)         |
| Credentials (Cookies) | nicht erlaubt (das Frontend sendet `credentials: 'omit'`) |
| Max-Age               | 1800 s (Spring-Standard)                                  |

Antwort auf einen Preflight vom Demo-Server:

```text
HTTP/1.1 200
Access-Control-Allow-Origin: http://localhost:9000
Access-Control-Allow-Methods: GET,POST,PUT,DELETE,OPTIONS
Access-Control-Allow-Headers: Content-Type
Access-Control-Expose-Headers: Content-Disposition
Access-Control-Max-Age: 1800
```

Mit Spring Security brauchst du zusätzlich `.cors(Customizer.withDefaults())` in der
`SecurityFilterChain`, sonst lehnt die Filterkette den Preflight mit 401 ab, bevor Spring MVC ihn
sieht. Wer CORS lieber zentral für die ganze Anwendung regelt (Bean `CorsConfigurationSource`), lässt
`allowed-origins` leer.

## 4.6 Jackson

Die Bibliothek verwendet den `JsonMapper` der Anwendung, also alle `spring.jackson.*`-Einstellungen.
Ihre Antworttypen sind explizit annotiert: `@JsonProperty` für mehrteilige snake_case-Namen
(`table_name`) und `@JsonInclude(ALWAYS)`, wo der Vertrag `null`-Felder verlangt. Eine globale
Einstellung wie `spring.jackson.default-property-inclusion: non_null` entfernt deshalb keine
Pflichtfelder. Einteilige Namen (`rowcount`, `colnames`, `result`) tragen keine Annotation. Eine
Namensstrategie, die auch einteilige Namen umschreibt (etwa `UPPER_CAMEL_CASE`), würde das Format
ändern. Prüfe die API nach Änderungen an `spring.jackson.*` mit einem Integrationstest.

Ein eigener `JsonMapper` nur für die Bibliothek ist als Bean `quasarDashboardJsonMapper` möglich, wird
aber selten gebraucht.

## 4.7 Cache

Der Ergebnis-Cache hält `QueryResult`s im Speicher der Instanz:

- **Schlüssel:** Dataset-ID, `result_type`, das `QueryObject` wie gesendet und die aufgelösten
  Zeitgrenzen. Relative Zeitbereiche wie `Last week` treffen also nur so lange denselben Eintrag, wie
  sie dieselben Grenzen ergeben.
- **TTL** `cache.time-to-live`, **Größe** `cache.max-entries` (LRU).
- **Nur kleine Ergebnisse:** Ergebnisse mit mehr als `cache.max-rows-per-entry` Zeilen (Standard
  10 000) werden nicht gespeichert. 500 Einträge à 50 000 Zeilen würden sonst leicht Gigabytes belegen.
- **Umgehen:** `"force": true` im `QueryContext` (der Refresh-Button des Frontends) rechnet neu und
  aktualisiert den Eintrag.
- **Treffer** tragen `is_cached: true`; `queried_dttm` bleibt der Zeitpunkt der ursprünglichen Abfrage.
- **Kein automatisches Invalidieren** bei Datenänderungen. Wähle die TTL nach der Aktualität deiner
  Daten: bei stündlichen Ladeläufen z. B. `15m`, bei Echtzeitdaten `0`.

Programmatisch leeren: `ResultCache.clear()` (Bean `quasarDashboardResultCache`), z. B. am Ende eines
ETL-Laufs.

## 4.8 Logging

| Logger                                               | Level   | Inhalt                                                                                          |
| ---------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------- |
| `de.jentsch.quasardashboard.query.QueryExecutor`     | `DEBUG` | Jedes ausgeführte Chart-SQL mit eingesetzten Werten                                             |
| `de.jentsch.quasardashboard.web.ApiExceptionHandler` | `WARN`  | Datenbankfehler einer Abfrage (Antwort 500 `GENERIC_DB_ENGINE_ERROR`) mit Referenz `[a1b2c3d4]` |
| `de.jentsch.quasardashboard.web.ApiExceptionHandler` | `WARN`  | Abgebrochene Abfrage (Antwort 504 `BACKEND_TIMEOUT_ERROR`) mit Referenz                         |
| `de.jentsch.quasardashboard.web.ApiExceptionHandler` | `ERROR` | Unerwartete Fehler (Antwort 500 `GENERIC_BACKEND_ERROR`)                                        |

```yaml
logging:
  level:
    de.jentsch.quasardashboard.query.QueryExecutor: DEBUG
```

```text
DEBUG … d.j.quasardashboard.query.QueryExecutor : Chart data query: SELECT "region" AS qd_c0, (SUM(revenue)) AS qd_m0 FROM "public"."sales" GROUP BY "region" ORDER BY 1 ASC NULLS LAST
```

Die Antwort auf einen Datenbankfehler nennt nur die Referenz, etwa
`Database error (reference a1b2c3d4)`. Mit ihr findest du die vollständige Meldung samt Stacktrace im
Log (`Query failed [a1b2c3d4]`). So erfährt ein Client nichts über Tabellen, Spalten oder SQL; in der
Entwicklung zeigt `expose-database-errors: true` die Meldung direkt.

Das geloggte SQL enthält Filterwerte im Klartext. Schalte `DEBUG` in Produktion nur gezielt ein, wenn
Filterwerte personenbezogen sein können.
