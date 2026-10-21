# 8. Erweitern

Die Bibliothek ist auf Erweiterung über Beans ausgelegt: eigene Dialekte, eigenes Routing, eigene
Endpunkte, die die Engine nutzen, und Zugriffsregeln vor der API. Die Beispiele dieses Kapitels
stammen wie die des Integrationsguides aus der getesteten Beispielanwendung
[`backend/examples/reporting-service`](../../backend/examples/reporting-service/README.md)
(`DuckDbDialect`, `WarehouseConfiguration`, `RevenueReport`, `DatasetAccessFilter`).

## 8.1 Eigener SQL-Dialekt

Ein Dialekt liefert die datenbankspezifischen Bausteine. Alles andere erzeugt der Compiler in
Standard-SQL.

**Methoden von `SqlDialect`:**

| Methode                          | Standard                                      | Überschreiben, wenn …                                |
| -------------------------------- | --------------------------------------------- | ---------------------------------------------------- |
| `name()`                         | – (Pflicht)                                   | Kurzname für Logs                                    |
| `supports(productName)`          | – (Pflicht)                                   | `DatabaseMetaData.getDatabaseProductName()` passt    |
| `timeGrain(expression, grain)`   | – (Pflicht)                                   | Abschneiden auf Zeitraster (UTC)                     |
| `quote(identifier)`              | `"name"` mit verdoppelten `"`                 | die Datenbank anders quotet (z. B. Backticks)        |
| `toDouble(expression)`           | `CAST(x AS DOUBLE PRECISION)`                 | der Typ anders heißt                                 |
| `toText(expression)`             | `CAST(x AS VARCHAR)`                          | der Typ anders heißt                                 |
| `binaryCollation(text)`          | unverändert                                   | die Standardkollation nicht nach Codepoints sortiert |
| `ilike()`                        | `ILIKE`                                       | es kein `ILIKE` gibt                                 |
| `limitOffset(limit, offset)`     | ` LIMIT n OFFSET m`                           | z. B. `OFFSET m ROWS FETCH NEXT n ROWS ONLY`         |
| `restartIdentity(table, col, n)` | `ALTER TABLE … ALTER COLUMN … RESTART WITH n` | die Metadaten auf dieser Datenbank liegen sollen     |

**Was die Datenbank außerdem können muss**, weil der Compiler es direkt erzeugt:
`NULLS LAST` in `ORDER BY`, `ORDER BY` mit Spaltenpositionen, `IS NOT DISTINCT FROM`,
`LIKE … ESCAPE '\'`, `COUNT(DISTINCT …)`, `JOIN` auf eine Unterabfrage mit Alias und
`CAST(x AS TIMESTAMP)`. PostgreSQL, H2 und DuckDB erfüllen das (geprüft). MySQL/MariaDB (kein
`NULLS LAST`) und SQL Server (kein `NULLS LAST`, kein `LIMIT`) bräuchten Änderungen am Compiler.

**Beispiel: DuckDB als Analyse-Datenbank**

```java
package com.example.reporting;

import de.jentsch.quasardashboard.sql.SqlDialect;
import de.jentsch.quasardashboard.time.TimeGrain;

/**
 * DuckDB as analytic database. Everything else (quoting, ILIKE, LIMIT/OFFSET, NULLS LAST, IS NOT
 * DISTINCT FROM, binary string order) works with the defaults of {@link SqlDialect}.
 */
public class DuckDbDialect implements SqlDialect {

    @Override
    public String name() {
        return "duckdb";
    }

    @Override
    public boolean supports(String databaseProductName) {
        return "DuckDB".equalsIgnoreCase(databaseProductName);
    }

    @Override
    public String timeGrain(String expression, TimeGrain grain) {
        String ts = "CAST(" + expression + " AS TIMESTAMP)";
        if (grain.minuteBucket() > 0) {
            return "time_bucket(INTERVAL '" + grain.minuteBucket() + " minutes', " + ts + ", TIMESTAMP '2000-01-01 00:00:00')";
        }
        return "date_trunc('" + grain.unit() + "', " + ts + ")";
    }

    @Override
    public String toDouble(String expression) {
        return "CAST(" + expression + " AS DOUBLE)";
    }
}
```

Registrieren:

```java
@Bean
SqlDialect duckDbDialect() {
    return new DuckDbDialect();
}
```

`SqlDialects` nimmt alle `SqlDialect`-Beans auf. Der Dialekt gilt für jede `DataSource`, deren
Produktname passt, hier also für eine DuckDB-Analyse-Datenbank hinter dem
`AnalyticsDataSourceProvider`. Die Metadaten bleiben in der primären Datenbank. DuckDB kennt keine
Identity-Spalten und eignet sich nicht für `qd_*`.

**Testen ohne Spring-Kontext.** Der Compiler und der Executor sind öffentlich, ein Dialekt lässt sich
direkt gegen eine echte Datenbank prüfen:

```java
class DuckDbDialectTest {

    private static final Instant NOW = Instant.parse("2026-03-31T00:00:00Z");
    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static SingleConnectionDataSource duckdb;

    private static final Dataset ORDERS = new Dataset(1, "orders", null, new DatabaseRef(1, "duck"), null, "ts",
            List.of(column(1, "ts", "TIMESTAMP", Models.TEMPORAL), column(2, "region", "VARCHAR", Models.STRING),
                    column(3, "amount", "DECIMAL(12,2)", Models.NUMERIC), column(4, "qty", "INTEGER", Models.NUMERIC)),
            List.of(new DatasetMetric(1, "revenue", null, "SUM(amount)", null, null)), "2026-01-01T00:00:00.000Z");

    private static DatasetColumn column(long id, String name, String type, int generic) {
        return new DatasetColumn(id, name, null, type, generic, generic == Models.TEMPORAL, true, true, null);
    }

    @BeforeAll
    static void data() {
        duckdb = new SingleConnectionDataSource("jdbc:duckdb:", true);
        JdbcTemplate jdbc = new JdbcTemplate(duckdb);
        jdbc.execute("CREATE TABLE orders (ts TIMESTAMP, region VARCHAR, amount DECIMAL(12,2), qty INTEGER)");
        jdbc.execute("INSERT INTO orders VALUES (TIMESTAMP '2026-01-10 10:07:00', 'emea', 10.5, 1), "
                + "(TIMESTAMP '2026-01-10 10:20:00', 'EMEA', 4.5, 2), (TIMESTAMP '2026-02-01 08:00:00', 'AMER', 100, 3), "
                + "(TIMESTAMP '2026-03-15 09:00:00', 'APAC', 7, 4), (TIMESTAMP '2026-03-16 09:00:00', NULL, 1, 1)");
    }

    private static QueryResult run(String json, String resultType) {
        CompiledQuery q = QueryCompiler.compile(ORDERS, QueryObject.parse(MAPPER.readTree(json)), resultType, new DuckDbDialect(), NOW);
        return new QueryExecutor().execute(q, duckdb, resultType, NOW);
    }

    @Test
    void monthBuckets() {
        assertThat(run("""
                {"columns":["ts"],"metrics":["revenue"],"time_grain":"P1M","time_range":"Last quarter"}""", "full").data())
                .containsExactly(
                        Map.of("ts", 1767225600000L, "revenue", 15L),
                        Map.of("ts", 1769904000000L, "revenue", 100L),
                        Map.of("ts", 1772323200000L, "revenue", 8L));
    }

    @Test
    void seriesLimitAndPaging() {
        assertThat(run("""
                {"columns":["ts","region"],"metrics":["revenue"],"time_grain":"P1Y","series_limit":2}""", "full").data())
                .extracting(r -> r.get("region")).containsExactly("AMER", "emea");
        assertThat(run("""
                {"columns":["region"],"metrics":["revenue"],"orderby":[["revenue",false]],"row_limit":2,"row_offset":1}""", "full").data())
                .extracting(r -> r.get("region")).containsExactly("emea", "APAC");
    }
}
```

Testabhängigkeit: `testRuntimeOnly("org.duckdb:duckdb_jdbc:1.1.3")`. Die Beispiel-Tests prüfen
außerdem 15-Minuten-Raster, `ILIKE`, `AVG` und `samples`.

**Gründlicher** prüfst du einen neuen Dialekt mit den Orakel-Fällen der Bibliothek
(`OracleTest`). Dafür bleiben die Metadaten auf H2, und ein `AnalyticsDataSourceProvider` leitet
die Abfragen auf die neue Datenbank, in die `SampleData.installFacts()` die Beispiel-Fakten lädt.
Abweichungen zeigen dann sehr genau, wo sich Funktionen der Datenbank anders verhalten
(Rundung, Wochenbeginn, Kollation).

## 8.2 Datenquellen-Routing

`AnalyticsDataSourceProvider` bekommt die `DatabaseRef` eines Datasets (ID und `database_name`) und
liefert die `DataSource`. Typische Varianten:

```java
// nach Name, feste Zuordnung aus der Konfiguration
@Bean
AnalyticsDataSourceProvider analyticsDataSources(DataSource dataSource,
        @Qualifier("warehouse") DataSource warehouse, @Qualifier("finance") DataSource finance) {
    Map<String, DataSource> byName = Map.of("warehouse", warehouse, "finance", finance);
    return database -> byName.getOrDefault(database.databaseName(), dataSource);
}
```

```java
// unbekannte Datenbanken ablehnen statt still auf die primäre DataSource zu fallen
return database -> Optional.ofNullable(byName.get(database.databaseName()))
        .orElseThrow(() -> new IllegalStateException("No data source for database " + database.databaseName()));
```

Regeln:

- **Stabile Instanzen:** Für dieselbe Datenbank immer dieselbe `DataSource` liefern. Der Dialekt wird
  je Instanz gecacht. Pools, die bei jedem Aufruf neu entstehen, laufen voll.
- **Fehler:** Eine Ausnahme im Provider wird zu 500 `GENERIC_BACKEND_ERROR`; die Meldung steht nur im
  Log.
- **Metadaten** liegen immer in der primären `DataSource` der Anwendung. Schema-Initialisierung,
  Transaktionen und `MetadataStore` hängen gemeinsam an ihr.

## 8.3 Die Engine in eigenem Code nutzen

Repositories und Services sind öffentliche Beans. Damit lassen sich eigene Funktionen bauen, die
dieselbe Abfragelogik verwenden wie das Frontend, etwa ein geplanter Report-Versand:

```java
package com.example.reporting;

import de.jentsch.quasardashboard.query.QueryResult;
import de.jentsch.quasardashboard.service.ChartDataService;
import de.jentsch.quasardashboard.service.ChartDataService.CsvOutcome;
import de.jentsch.quasardashboard.service.ChartDataService.JsonOutcome;
import java.util.List;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** Uses the query engine outside of HTTP, e.g. for a scheduled e-mail report. */
@Service
class RevenueReport {

    private final ChartDataService chartData;
    private final JsonMapper mapper;

    RevenueReport(ChartDataService chartData, JsonMapper mapper) {
        this.chartData = chartData;
        this.mapper = mapper;
    }

    /** Revenue per region of the last month as CSV file content. */
    String lastMonthCsv() {
        ObjectNode context = (ObjectNode) mapper.readTree("""
                {"datasource": {"id": 1, "type": "table"},
                 "queries": [{"columns": ["region"], "metrics": ["revenue"], "time_range": "Last month",
                              "orderby": [["revenue", false]]}],
                 "result_format": "csv", "result_type": "full", "force": true}""");
        return switch (chartData.run(context, "revenue-last-month")) {
            case CsvOutcome csv -> csv.content();
            case JsonOutcome json -> throw new IllegalStateException("CSV expected");
        };
    }

    /** The same query as rows. */
    List<QueryResult> rows(ObjectNode context) {
        context.put("result_format", "json");
        return ((JsonOutcome) chartData.run(context, null)).result();
    }
}
```

Weitere Einstiegspunkte:

| Bedarf                                         | Verwenden                                                                                             |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Gespeicherten Chart ausführen                  | `ChartService.get(id).queryContext()` → `ChartDataService.run(…, sliceName)`                          |
| Dataset lesen                                  | `DatasetService.get(id)` oder `DatasetRepository.find(id)`                                            |
| SQL nur erzeugen (Vorschau, Audit)             | `QueryCompiler.compile(dataset, QueryObject.parse(json), "query", dialect, now)` → `main().display()` |
| Zeitbereich auflösen                           | `TimeRange.parse("Last week", Instant.now())`                                                         |
| Dashboards anlegen (z. B. Vorlagen beim Start) | `DashboardService.create(json)` mit denselben Regeln wie die API                                      |

Die Services werfen `ApiException` und `QueryValidationException`. In eigenen Controllern greift
die Fehlerbehandlung der Bibliothek **nicht**, sie gilt nur für deren Controller. Fange die
Ausnahmen selbst ab oder ergänze einen eigenen `@RestControllerAdvice`.

## 8.4 Zugriffsregeln je Dataset

Rollen auf URL-Ebene reichen nicht, wenn Nutzer nur **bestimmte Datasets** sehen dürfen: Bei
`POST /chart/data` steht die Dataset-ID im Body. Ein Filter nach der Authentifizierung prüft deshalb
jede Route, die Daten eines Datasets liefert:

| Route                                      | Dataset-ID aus                           |
| ------------------------------------------ | ---------------------------------------- |
| `POST /chart/data`                         | Body `datasource.id`                     |
| `GET /chart/{id}/data`                     | `datasource_id` des gespeicherten Charts |
| `GET /dataset/{id}`, `…/column/{c}/values` | Pfad                                     |

```java
package com.example.reporting;

/**
 * Dataset permissions: editors may query every dataset, everybody else needs the authority
 * {@code dataset:<id>}. Covers every route that reads rows of a dataset.
 */
class DatasetAccessFilter extends OncePerRequestFilter {

    private static final PathPattern QUERY = PathPatternParser.defaultInstance.parse("/api/v1/chart/data");
    private static final PathPattern SAVED_CHART_DATA = PathPatternParser.defaultInstance.parse("/api/v1/chart/{id}/data");
    private static final PathPattern DATASET = PathPatternParser.defaultInstance.parse("/api/v1/dataset/{id}/**");

    private final ChartRepository charts;
    private final JsonMapper mapper;

    DatasetAccessFilter(ChartRepository charts, JsonMapper mapper) {
        this.charts = charts;
        this.mapper = mapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        PathContainer path = PathContainer.parsePath(request.getRequestURI());
        HttpServletRequest next = request;
        Optional<Long> datasetId = Optional.empty();
        if ("POST".equals(request.getMethod()) && QUERY.matches(path)) {
            CachedBodyRequest cached = new CachedBodyRequest(request);
            next = cached;
            datasetId = datasetOfQuery(cached.body);
        } else if ("GET".equals(request.getMethod())) {
            PathPattern.PathMatchInfo chart = SAVED_CHART_DATA.matchAndExtract(path);
            PathPattern.PathMatchInfo dataset = DATASET.matchAndExtract(path);
            if (chart != null) {
                datasetId = number(chart.getUriVariables().get("id")).flatMap(charts::find).map(Chart::datasourceId);
            } else if (dataset != null) {
                datasetId = number(dataset.getUriVariables().get("id"));
            }
        }
        if (datasetId.isPresent() && !mayQuery(datasetId.get())) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType("application/json");
            response.getWriter().write("{\"message\":\"Access to dataset " + datasetId.get() + " denied\"}");
            return;
        }
        chain.doFilter(next, response);
    }

    private static boolean mayQuery(long datasetId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_EDITOR") || a.getAuthority().equals("dataset:" + datasetId));
    }

    /** {@code datasource.id} of a QueryContext; invalid bodies are left to the API (400). */
    private Optional<Long> datasetOfQuery(byte[] body) {
        try {
            JsonNode id = mapper.readTree(body).path("datasource").path("id");
            return id.isIntegralNumber() ? Optional.of(id.longValue()) : Optional.empty();
        } catch (JacksonException e) {
            return Optional.empty();
        }
    }

    private static Optional<Long> number(String raw) {
        try {
            return Optional.of(Long.parseLong(raw));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    /** Reads the body once so that the filter and the controller can both see it. */
    private static final class CachedBodyRequest extends HttpServletRequestWrapper {

        final byte[] body;

        CachedBodyRequest(HttpServletRequest request) throws IOException {
            super(request);
            this.body = request.getInputStream().readAllBytes();
        }

        @Override
        public ServletInputStream getInputStream() {
            ByteArrayInputStream in = new ByteArrayInputStream(body);
            return new ServletInputStream() {
                @Override
                public int read() {
                    return in.read();
                }

                @Override
                public boolean isFinished() {
                    return in.available() == 0;
                }

                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setReadListener(ReadListener listener) {
                    throw new UnsupportedOperationException();
                }
            };
        }

        @Override
        public BufferedReader getReader() {
            return new BufferedReader(new InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
        }
    }
}
```

(Imports: `jakarta.servlet.*`, `jakarta.servlet.http.*`, `java.io.*`, `java.nio.charset.StandardCharsets`,
`java.util.Optional`, `org.springframework.http.server.PathContainer`,
`org.springframework.security.core.*`, `org.springframework.web.filter.OncePerRequestFilter`,
`org.springframework.web.util.pattern.*`, `tools.jackson.*`, `ChartRepository`, `Models.Chart`.)

Einhängen in die `SecurityFilterChain` aus dem Integrationsguide, nach der Rollenprüfung:

```java
@Bean
SecurityFilterChain dashboardApi(HttpSecurity http, ChartRepository charts, JsonMapper mapper) throws Exception {
    return http
            // … wie in Schritt 5 …
            .addFilterAfter(new DatasetAccessFilter(charts, mapper), AuthorizationFilter.class)
            .build();
}
```

- Den Filter **nicht** als `@Component` registrieren. Spring Boot würde ihn sonst zusätzlich als
  gewöhnlichen Servlet-Filter für alle Pfade einhängen, außerhalb der Security-Kette.
- Der Filter verlässt sich nur auf die Pfade des Vertrags, nicht auf Klassen der Bibliothek.
- Ungültige Bodies lässt er durch, damit die API ihr eigenes 400 liefert.
- **Nicht abgedeckt:** Listen und Metadaten (`GET /dataset/` zeigt Tabellennamen, `GET /chart/{id}`
  das gespeicherte `query_context`). Sie enthalten keine Datenzeilen. Wer auch sie verbergen muss,
  filtert die Listenantworten zusätzlich, oder trennt Mandanten über eigene Instanzen bzw.
  Datenbanken.
- Die Berechtigungen kommen hier aus Token-Authorities (`dataset:1`). Genauso gut können sie aus
  einer eigenen Tabelle oder einem Berechtigungsdienst stammen.

Getestet ist der Filter mit dem Integrationstest `datasetPermissionsApplyToEveryDataRoute`: erlaubte
und verbotene Abfrage, Dataset-Details, Spaltenwerte, gespeicherter Chart und ungültiger Body.

## 8.5 Eigene Endpunkte neben der API

- Lege eigene Controller **außerhalb** von `{api-prefix}` an (z. B. `/api/reporting/**`) oder wähle
  Pfade, die der Vertrag nicht belegt. Gleiche Pfade führen zu einem Mapping-Konflikt beim Start.
- Die Fehlerbehandlung der Bibliothek wirkt nicht auf eigene Controller (siehe 8.3).
- Für ein anderes Präfix der Bibliotheks-API reicht `quasar-dashboard.api-prefix`. Das Frontend
  bekommt denselben Wert als `apiPrefix`.

## 8.6 An der Bibliothek mitarbeiten

Der REST-Vertrag ist zwischen Frontend, Mock-Backend und Java-Backend geteilt. Eine Änderung am
Verhalten berührt deshalb meist alle drei:

1. Vertrag anpassen: `docs/developer-guide/11-backend-anbindung.md` und die Referenz.
2. Mock-Backend (`packages/mock-backend`) als ausführbare Spezifikation ändern und testen.
3. Neue Orakel-Fälle in `packages/mock-backend/scripts/export-backend-fixtures.export.ts` ergänzen und
   mit `pnpm --filter @jentsch/mock-backend export:backend-fixtures` exportieren.
4. Java-Backend anpassen, bis `./gradlew build` grün ist. Der Build prüft `-Werror`, alle Tests auf
   H2 und PostgreSQL sowie die Abdeckung (Zeilen ≥ 90 %, Zweige ≥ 80 %).
5. Von Hand prüfen mit Demo-Backend und Frontend im Proxy-Modus
   ([12.5](12-am-backend-entwickeln.md#125-frontend-und-backend-zusammen-dev-proxy)).
6. CHANGELOG, bei Schema-Änderungen mit Migrations-SQL für Anwendungen mit
   `initialize-schema: never`; bei Entwurfsentscheidungen ein ADR in `docs/DECISIONS.md`.
