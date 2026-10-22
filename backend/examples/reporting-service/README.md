# Example: reporting-service

A small Spring Boot application that embeds `quasar-dashboard-backend` the way the
[integration guide](../../../docs/backend-handbuch/03-integrationsguide.md) (German) recommends. The
Java classes, migrations and tests shown in the guide and in the chapter
[Erweitern](../../../docs/backend-handbuch/08-erweitern.md) are taken from this project, partly
shortened; here they are complete and tested.

```bash
cd backend
./gradlew -p examples/reporting-service build      # compile (-Werror) and 13 tests
```

The project is a separate Gradle build. `settings.gradle.kts` includes the library build of this
repository (`includeBuild("../..")`), so it always compiles against the current library sources, and
nothing has to be published first.

## What it shows

| File                                      | Topic                                                                                                                       | Guide         |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `build.gradle.kts`, `settings.gradle.kts` | Dependency on the library, Flyway, Spring Security, JDBC drivers                                                            | Step 1        |
| `db/migration/V1__…sql`                   | `qd_*` tables managed by Flyway (`quasar-dashboard.metadata.initialize-schema: never`)                                      | Step 2        |
| `WarehouseConfiguration`                  | Second connection pool for the analytic data (`@Bean(defaultCandidate = false)`, routing)                                   | Step 3        |
| `db/migration/V2__…sql`                   | Registering a dataset as SQL migration (`customers`)                                                                        | Step 4 A      |
| `db/migration/V3__…sql`                   | Schema change of a later library version (`version` columns for optimistic locking)                                         | Step 2        |
| `DashboardCatalog`                        | Registering a dataset in Java on startup, idempotent (`orders`)                                                             | Step 4 B      |
| `SecurityConfiguration`                   | JWT resource server, roles `VIEWER`/`EDITOR`, CORS preflight, stateless; paths from `quasar-dashboard.api-prefix`           | Step 5        |
| `application.yml`                         | Data sources, JWT claims, `quasar-dashboard.*` properties                                                                   | Step 6        |
| `DashboardApiIntegrationTest`             | Tests of the seams: schema, registration, routing, roles, CORS, dataset permissions (also below a context path, body limit) | Step 8        |
| `CustomApiPrefixTest`                     | Roles and dataset permissions with another `quasar-dashboard.api-prefix`                                                    | Step 5        |
| `DatasetAccessFilter`                     | Permissions per dataset (`dataset:<id>` authorities) for every route that reads rows; fails closed, 1 MiB body limit        | Erweitern 8.4 |
| `DuckDbDialect`, `DuckDbDialectTest`      | Own `SqlDialect` for DuckDB and the query engine without a Spring context                                                   | Erweitern 8.1 |
| `RevenueReport`                           | The query engine outside of HTTP (`ChartDataService`), e.g. for a scheduled CSV report                                      | Erweitern 8.3 |

Both data sources are H2 in memory, so the build needs no database server. In production
`spring.datasource` and `app.warehouse` point to PostgreSQL (the driver and
`flyway-database-postgresql` are already on the classpath). Use a read-only user for the warehouse.

## Running it

`./gradlew -p examples/reporting-service bootRun` starts the service on port 8080. Every request needs
a bearer token of the identity provider configured under
`spring.security.oauth2.resourceserver.jwt.jwk-set-uri` (a placeholder in `application.yml`), and
`POST /chart/data` needs the warehouse tables `shop.orders` and `shop.customers`. The tests create
both: they set up the tables in `@BeforeEach` and authenticate with `jwt()` from
`spring-security-test`.

## Using it as a template

1. Copy the directory into your own repository and rename the package `com.example.reporting`.
2. Replace `includeBuild("../..")` in `settings.gradle.kts` with the repository that holds the
   published library: `mavenLocal()` after `./gradlew publishToMavenLocal` in `backend/`, or your
   company repository.
3. Keep `V1__quasar_dashboard_metadata.sql` unchanged. When a later library version changes
   `schema.sql`, add the difference as a new migration.
4. Replace the example datasets, roles and the issuer of the tokens with your own.
