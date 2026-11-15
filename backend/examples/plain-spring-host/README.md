# Example: plain-spring-host

An application **without Spring Boot** that embeds the dashboard, backend and frontend:

- **Backend:** plain Spring Framework 7, JPA (Hibernate), QueryDSL and embedded Jetty with
  `quasar-dashboard-backend`.
- **Frontend** ([`frontend/`](frontend)): a Quasar app with `@jentsch/quasar-dashboard` built in.

It is the tested counterpart of the guide
[Integration in eine bestehende Anwendung ohne Spring Boot](../../../docs/integration-bestehende-anwendung.md)
(German). The classes, the Liquibase changelog, the frontend files and the tests shown there are taken
from this project, partly shortened; here they are complete.

```bash
cd backend
./gradlew -p examples/plain-spring-host build      # backend: compile (-Werror) and 58 tests

cd ..                                              # repository root
pnpm --filter plain-spring-host-frontend test      # frontend: 25 unit tests
pnpm test:e2e:host                                 # both together: 35 browser tests
```

The backend is a separate Gradle build. `settings.gradle.kts` includes the library build of this
repository (`includeBuild("../..")`), so it always compiles against the current library sources, and
nothing has to be published first. Its versions (`gradle/libs.versions.toml`) are those of the
application the guide was written for. The frontend is a package of the pnpm workspace and uses the
library from its sources as well.

## How it is built

The package `com.example.app` stands for the application that exists already, `com.example.app.bi`
is what the integration adds.

```text
Jetty
├── AppLogin (filter)          /api/*        the login of the application
├── SessionServlet             /api/session  its login endpoint (session cookie)
├── OrdersApiServlet           /api/*        its REST API (in the real application: CXF)
├── DispatcherServlet          /api/bi/*     new: the dashboard API under /api/bi/v1
│     └── DashboardApiConfiguration          own context, child of the application context
└── DefaultServlet             /             the built frontend (frontend/dist/spa)
```

Everything of the dashboard lives in the context of the new servlet. The application context keeps its
single data source and transaction manager and gets exactly one new bean, `CallerRoles`.

The frontend has the same split: the login, the layout and the orders page stand for the app that
exists already; the boot file `dashboard.ts`, the pages below `src/pages/bi` and the two charts on the
orders page are what the integration adds.

## What it shows

### Backend

| File                                                 | Topic                                                                                                         | Guide      |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------- |
| `build.gradle.kts`, `gradle/libs.versions.toml`      | The library without Spring Boot (`exclude(group = "org.springframework.boot")`), `spring-webmvc`, Jackson 3   | Section 4  |
| `db/bi/changelog.xml`, `quasar-dashboard-schema.sql` | `qd_*` tables in the reporting database, managed by Liquibase (a copy of the library's `schema.sql`)          | Section 5  |
| `db/bi/order-facts.sql`                              | A flat reporting table as the table of a dataset                                                              | Section 5  |
| `DashboardApiConfiguration`, `dashboard.properties`  | The library's beans wired by hand; the reporting data source and its transaction template                     | Section 6  |
| `HostServer`                                         | The `DispatcherServlet` next to the existing servlets and filter on embedded Jetty; the built frontend        | Section 6  |
| `CallerRoles`, `AppConfig.callerRoles()`             | The bridge to the login of the application                                                                    | Section 7  |
| `DashboardAccessInterceptor`                         | Rights: readers read and query, editors change; decided by the mapping Spring MVC matched, fails closed       | Section 7  |
| `AppLogin`, `SessionServlet`                         | Stand-ins for the login: session cookie (`HttpOnly`, `SameSite=Strict`) with a CSRF header, HTTP Basic        | Section 7  |
| `BiCatalog`                                          | Registering a dataset on startup without Spring Boot (`InitializingBean`), idempotent                         | Section 8  |
| `OrderFactsExport`                                   | Filling the reporting table with a QueryDSL query on the entities; clears the result cache                    | Section 9  |
| `AbstractDashboardApiTest`                           | The seams over HTTP against the real server: mapping, schema, rights, export, cache, CSV, error format        | Section 11 |
| `DashboardApiOnH2Test`, `DashboardApiOnPostgresTest` | The same 17 tests with H2 and with a real PostgreSQL (embedded binaries, no Docker) as reporting database     | Section 11 |
| `LowerCaseH2Database`, `META-INF/services`           | Liquibase on H2 with `DATABASE_TO_LOWER`: asks the driver how names are stored, so a restart finds its tables | Section 11 |
| `RestartOnPostgresTest`, `RestartOnH2Test`           | A restart on the same reporting database keeps schema, datasets and dashboards                                | Section 11 |
| `AppSessionTest`                                     | Session login, CSRF header, logout, and the built frontend served next to the APIs                            | Section 7  |
| `DashboardAccessInterceptorTest`                     | The rights matrix without a server                                                                            | Section 7  |
| `AppConfig`, `OrderService`, `OrderLine`, `Customer` | The existing application: `@Transactional`, JPA, QueryDSL, an entity with a soft delete (`@SQLRestriction`)   | –          |
| `OrdersApiServlet`, `DemoData`                       | Stand-in for the application's REST API; the orders the runnable example starts with                          | –          |

Both databases are H2 in memory, so the build needs no database server: `app` stands for the
operational database, `bi` for the reporting database. In production the reporting database is
PostgreSQL (`bi.datasource.*` in `dashboard.properties`; the driver is on the classpath).

### Frontend

| File                                           | Topic                                                                                                     | Guide        |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------ |
| `quasar.config.ts`                             | Boot order, Quasar plugins and icons the library needs, dev proxy for `/api`                              | Section 10.1 |
| `src/boot/dashboard.ts`                        | The plugin with `apiPrefix: '/api/bi/v1'` and the login of the app in its `fetch`                         | Section 10.3 |
| `src/api/app-fetch.ts`                         | What every request carries: session cookie and CSRF header; a 401 of the dashboard API ends the session   | Section 10.3 |
| `src/stores/session.ts`, `src/boot/session.ts` | Who is logged in and with which roles (`GET /api/session`), also after a reload                           | Section 10.3 |
| `src/router/routes.ts`, `src/router/guard.ts`  | Dashboard pages below `/bi`, readers and editors get different routes                                     | Section 10.4 |
| `src/layouts/MainLayout.vue`                   | Menu entries by role; back to the login when the session ended on the server                              | Section 10.4 |
| `src/pages/bi/DashboardPage.vue`               | `QdDashboard` with `:editable` for editors only                                                           | Section 10.4 |
| `src/pages/bi/ReportsPage.vue`                 | An own page on the typed API of the library: the published dashboards for readers                         | Section 10.4 |
| `src/pages/bi/*Page.vue`                       | Datasets, charts, chart builder and dashboard list for editors                                            | Section 10.4 |
| `src/pages/OrdersPage.vue`                     | Charts of the library inside an existing page (`QdChartRenderer` with parameters, no saved chart)         | Section 10.5 |
| `test/unit`                                    | Route guard, session store and request helpers (Vitest, no browser)                                       | Section 11   |
| `e2e/*.spec.ts`, `e2e/start-host.mjs`          | Browser tests of frontend and backend together (Playwright); the script builds both and starts the server | Section 11   |

## Running it

Backend and built frontend from one server:

```bash
pnpm --filter plain-spring-host-frontend build                       # repository root, once
cd backend
./gradlew -p examples/plain-spring-host run                          # http://localhost:8080
./gradlew -p examples/plain-spring-host run --args=9090              # another port
```

The server starts with a few orders (`DemoData`) and runs the export once. It serves
`frontend/dist/spa` if that build exists, otherwise only the APIs. There are three demo users whose
password is their name: `viewer` (`BI_VIEWER`), `editor` (`BI_EDITOR`) and `clerk` (no dashboard role).

For work on the frontend, start its dev server next to the backend. It forwards `/api` to the backend,
so the browser stays on one origin:

```bash
pnpm --filter plain-spring-host-frontend dev                         # http://localhost:9100
HOST_API=http://localhost:9090 pnpm --filter plain-spring-host-frontend dev   # backend on another port
```

The browser logs in with a session cookie. Scripts can use HTTP Basic:

```bash
curl -u viewer:viewer http://localhost:8080/api/bi/v1/dataset/
curl -u viewer:viewer -H 'Content-Type: application/json' \
  -d '{"datasource":{"id":1,"type":"table"},"queries":[{"columns":["region"],"metrics":["revenue"]}],"result_format":"json","result_type":"full"}' \
  http://localhost:8080/api/bi/v1/chart/data
curl -u clerk:clerk http://localhost:8080/api/orders        # the application's own API
```

## The browser tests

`pnpm test:e2e:host` (repository root) builds the frontend, builds the backend, starts the server on
port 18090 and runs 35 tests in Chromium against it. Nothing is mocked: the tests use the real APIs
with their H2 databases and create the charts and dashboards they need through the REST API.

| Spec              | What it covers                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------- |
| `login.spec.ts`   | Login form, wrong password, redirect back to the wanted page, cookie flags, reload, logout               |
| `roles.spec.ts`   | What the app offers each role, and what the backend refuses whatever the app shows (rights, CSRF header) |
| `orders.spec.ts`  | The existing page with its own API and two embedded charts; their requests carry the login of the app    |
| `viewer.spec.ts`  | Reports list, numbers of the reporting table in charts, no edit mode, region filter, CSV, chart errors   |
| `editor.spec.ts`  | Dataset preview, chart builder to a new dashboard, chart list, dashboard editing, stale version (409)    |
| `session.spec.ts` | A session that ended on the server: back to the login and then back to the page                          |

`QD_USE_DIST=true pnpm test:e2e:host` (after `pnpm build:lib`) runs the same tests with the frontend
built against `packages/dashboard/dist`, the way an application outside of this repository consumes
the published package.

## Using it as a template

1. Copy the package `com.example.app.bi` and `src/main/resources/db/bi` into your application.
   `AppConfig`, `AppLogin`, `SessionServlet`, `OrdersApiServlet`, `OrderService` and the entities only
   stand for what you have already.
2. Replace `includeBuild("../..")` in `settings.gradle.kts` with the repository that holds the
   published library: `mavenLocal()` after `./gradlew publishToMavenLocal` in `backend/`, or your
   company repository. Keep the exclude of `org.springframework.boot`.
3. Register the `DispatcherServlet` the way your application registers its servlets (`HostServer`
   shows the programmatic way, the guide a `web.xml`), below the path your login filter covers.
4. Implement `CallerRoles` with your login and point `bi.datasource.*` to your reporting database.
5. Keep `quasar-dashboard-schema.sql` unchanged. When a later library version changes `schema.sql`, add
   the difference as a new changeSet.
6. Replace the example dataset and the export with your own.
7. In your Quasar app: take `src/boot/dashboard.ts`, `src/api/app-fetch.ts` and the pages below
   `src/pages/bi`, and hand your own login to `createDashboardFetch` (cookie, CSRF header or token).
