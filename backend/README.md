# Quasar Dashboard Backend

Spring Boot library that implements the Superset-like REST contract of `@jentsch/quasar-dashboard`
([REST reference](../docs/developer-guide/referenz/rest-api.md),
[backend chapter](../docs/developer-guide/11-backend-anbindung.md)) on top of a JDBC database. The
query engine translates `QueryObject`s into parameterized SQL; its results match the mock backend's
reference engine (`packages/mock-backend`) case for case on H2 and PostgreSQL.

**Detailed documentation (German):** [Backend-Handbuch](../docs/backend-handbuch/README.md) – REST
reference with examples, query engine, code architecture, integration guide and best practices.
Working on the backend itself (setup, Gradle, demo app, dev proxy, debugging, PostgreSQL, sample
data, checklists): [chapter 12](../docs/backend-handbuch/12-am-backend-entwickeln.md); implementation
details: [chapter 13](../docs/backend-handbuch/13-implementierungsdetails.md); architecture decisions:
[chapter 14](../docs/backend-handbuch/14-architekturentscheidungen.md).

Stack: Java 21, Spring Boot 4.1.1 (Web MVC, JDBC, Jackson 3), Gradle 9.8 (Kotlin DSL, version
catalog in `gradle/libs.versions.toml`).

| Module                                 | Content                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| `quasar-dashboard-backend`             | The library: auto-configuration, REST controllers, metadata store, SQL query engine        |
| `quasar-dashboard-backend-sample-data` | The mock backend's seed (4 fact tables, 4 datasets, 10 charts, 3 dashboards) as CSV + JSON |
| `quasar-dashboard-backend-demo`        | Runnable Spring Boot app: library + sample data on H2 (or PostgreSQL)                      |

## Quick start (demo)

```bash
cd backend
./gradlew :quasar-dashboard-backend-demo:bootRun        # http://localhost:8080/api/v1, H2 in memory
```

Frontend against it (second terminal, from the repository root):

```bash
cd apps/demo
VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm quasar dev
```

The dev server forwards `/api` to the backend, so the browser stays on one origin. Calling the backend
directly (`VITE_API_BASE_URL=http://localhost:8080`) works too: the demo allows `http://localhost:9000`
as CORS origin. The demo fixes "now" at `2026-06-30T00:00:00Z` like
the mock backend, so relative ranges ("Last week") show the same numbers.

PostgreSQL instead of H2:

```bash
QD_DB_URL=jdbc:postgresql://localhost:5432/quasar_dashboard QD_DB_USER=postgres QD_DB_PASSWORD=… \
  ./gradlew :quasar-dashboard-backend-demo:bootRun --args='--spring.profiles.active=postgres'
```

## Using the library

Publish the libraries first (`./gradlew publishToMavenLocal`, or include this build with
`includeBuild("…/backend")`), then:

```kotlin
dependencies {
    implementation("de.jentsch.quasardashboard:quasar-dashboard-backend:0.1.0-SNAPSHOT")
    runtimeOnly("org.postgresql:postgresql")
}
```

The auto-configuration (`QuasarDashboardAutoConfiguration`) activates when a `DataSource` bean and
Spring Web MVC are present. It registers the controllers below `quasar-dashboard.api-prefix`, creates
the metadata tables and wires all beans under names starting with `quasarDashboard`.

| Endpoint                                                         | Content                                             |
| ---------------------------------------------------------------- | --------------------------------------------------- |
| `GET /database/`, `GET /database/{id}`                           | Databases (lists take `?q=`)                        |
| `GET /dataset/`, `GET /dataset/{id}`                             | Datasets with columns and saved metrics             |
| `GET /dataset/{id}/column/{column}/values`                       | Distinct values for filters                         |
| `GET/POST /chart/`, `GET/PUT/DELETE /chart/{id}`                 | Charts (`params`, `query_context` as JSON objects)  |
| `POST /chart/data`, `GET /chart/{id}/data`                       | Query engine (`full`, `samples`, `query`; JSON/CSV) |
| `GET/POST /dashboard/`, `GET /dashboard/{idOrSlug}`              | Dashboards with layout and charts                   |
| `PUT/DELETE /dashboard/{id}`, `GET /dashboard/{idOrSlug}/charts` | Update, delete, charts of a dashboard               |
| `PUT /dashboard/{id}/filters`                                    | Native filter configuration                         |

List and create routes answer with and without a trailing slash. Errors use the Superset-like format
(`{ "message": …, "errors": [{ "error_type": … }] }`) with 400, 404, 409, 422, 500 and 504.
Charts and dashboards carry a `version`: a `PUT` based on a stale version is refused with 409
instead of overwriting someone else's changes.

### Example host application

[`examples/reporting-service`](examples/reporting-service/README.md) is a complete Spring Boot
application around the library: Flyway migrations for the `qd_*` tables, a separate warehouse
connection, dataset registration in SQL and Java, JWT roles, CORS, dataset permissions, a DuckDB
dialect and integration tests. It is a separate Gradle build that includes this one:

```bash
./gradlew -p examples/reporting-service build
```

[`examples/plain-spring-host`](examples/plain-spring-host/README.md) embeds the library into an
application **without Spring Boot**: plain Spring Framework 7 with JPA, QueryDSL and embedded Jetty.
The library's beans are wired by hand in an own `DispatcherServlet`, the reporting database is managed
by Liquibase and filled by a QueryDSL export. Its tests run on H2 and on an embedded PostgreSQL. The
example also has a Quasar frontend (`frontend/`) with the dashboard built into an existing app:
session login, roles, embedded charts, and browser tests of frontend and backend together.

```bash
./gradlew -p examples/plain-spring-host build
./gradlew -p examples/plain-spring-host run        # http://localhost:8080, users viewer/editor/clerk
pnpm test:e2e:host                                 # repository root: 35 browser tests
```

### Properties

| Property                                         | Default                               | Meaning                                                                |
| ------------------------------------------------ | ------------------------------------- | ---------------------------------------------------------------------- |
| `quasar-dashboard.enabled`                       | `true`                                | Switches the auto-configuration off                                    |
| `quasar-dashboard.api-prefix`                    | `/api/v1`                             | Path prefix (the frontend's `apiPrefix`)                               |
| `quasar-dashboard.fixed-now`                     | –                                     | Fixed "now" for relative time ranges; empty = system clock (UTC)       |
| `quasar-dashboard.metadata.initialize-schema`    | `always`                              | `never` when the host manages the `qd_*` tables (e.g. Flyway)          |
| `quasar-dashboard.cache.time-to-live`            | `5m`                                  | Lifetime of cached query results; `0` disables the cache               |
| `quasar-dashboard.cache.max-entries`             | `500`                                 | LRU size of the result cache                                           |
| `quasar-dashboard.cache.max-rows-per-entry`      | `10000`                               | Larger results are not cached                                          |
| `quasar-dashboard.query.max-row-limit`           | `50000`                               | Upper bound of `row_limit`, also when it is missing or `null`          |
| `quasar-dashboard.query.max-queries-per-request` | `100`                                 | Upper bound of `queries` in one request                                |
| `quasar-dashboard.query.timeout`                 | `30s`                                 | Time limit per SQL statement (504 `BACKEND_TIMEOUT_ERROR`); `0` = none |
| `quasar-dashboard.expose-database-errors`        | `false`                               | Return database messages to the client (development only)              |
| `quasar-dashboard.cors.allowed-origins`          | –                                     | Origins allowed to call the API; empty = no CORS mapping               |
| `quasar-dashboard.cors.allowed-headers`          | `Content-Type, Authorization, Accept` | Request headers allowed in CORS requests                               |

Authentication is not part of the library: protect the routes with Spring Security in the host
application like any other endpoint.

### Metadata schema

`de/jentsch/quasardashboard/metadata/schema.sql` creates `qd_database`, `qd_dataset`,
`qd_dataset_column`, `qd_dataset_metric`, `qd_chart`, `qd_dashboard` and the link table
`qd_dashboard_chart` (`CREATE TABLE IF NOT EXISTS`, portable between PostgreSQL and H2). JSON
documents (`params`, `query_context`, `position_json`, `json_metadata`) are stored as text. With
`initialize-schema=never`, copy the file into your migration tool.

### Registering datasets

Like in the reference, databases and datasets are read-only in the REST API. Register them in
code:

```java
long db = databases.insert(null, "analytics", "postgresql").id();
datasets.insert(new DatasetRepository.DatasetDefinition(null, db, "orders", "shop", "Orders", "order_date",
        List.of(ColumnDefinition.of("order_date", "TIMESTAMP", Models.TEMPORAL),
                ColumnDefinition.of("region", "VARCHAR", Models.STRING),
                ColumnDefinition.of("amount", "NUMERIC(12,2)", Models.NUMERIC)),
        List.of(new MetricDefinition("revenue", "Revenue", "SUM(amount)", ",.2f", null)),
        Instant.now()));
```

Saved metric expressions are SQL of the target database and are embedded unchanged.

### Several databases

By default every logical database uses the application's `DataSource`. Route databases to their
own connections with an `AnalyticsDataSourceProvider` bean:

```java
@Bean
AnalyticsDataSourceProvider analyticsDataSources(DataSource dataSource, @Qualifier("warehouse") DataSource warehouse) {
    return database -> "warehouse".equals(database.databaseName()) ? warehouse : dataSource;
}
```

### SQL dialects

`PostgresDialect` and `H2Dialect` are built in; the dialect is chosen by the JDBC product name of
the data source. Other databases need a `SqlDialect` bean (quoting, time grain bucketing, casts,
case-insensitive `LIKE`, binary collation, `LIMIT/OFFSET`). H2 must run with
`DATABASE_TO_LOWER=TRUE` so unquoted identifiers in saved metrics match the lower case columns.

## Tests

```bash
./gradlew build                                   # compile (-Werror), all tests, JaCoCo check
./gradlew :quasar-dashboard-backend:test --tests '*OracleTest'
```

- **Oracle tests** run 86 exported query cases of the reference engine against H2 and against an
  embedded PostgreSQL 18 (no Docker needed) and compare row by row. Regenerate the cases after
  changes to the mock engine with `pnpm --filter @jentsch/mock-backend export:backend-fixtures`.
- **API tests** cover every endpoint with MockMvc (success paths, list queries, 400/404/409/422/500)
  and run a second time against PostgreSQL (`PostgresApiTest`), including optimistic locking and
  the CSV formula guard; query limits, timeouts and schema upgrades have their own tests.
- Unit tests for time ranges, query parsing and SQL generation, auto-configuration, sample data
  and the demo application.

Coverage is enforced by `jacocoTestCoverageVerification` (line ≥ 90 %, branch ≥ 80 %); the HTML
report is in `quasar-dashboard-backend/build/reports/jacoco/test/html`.

Design decisions and deviations from the reference: [ADR-026](../docs/DECISIONS.md#adr-026-spring-boot-backend-library).
