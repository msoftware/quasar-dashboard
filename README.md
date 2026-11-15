# Quasar Dashboard

Monorepo for **`@jentsch/quasar-dashboard`**, a Superset-like dashboard library for Quasar 2, and
the backends behind its REST API: an MSW mock backend that runs in the browser and a Spring Boot
backend library (Java 21) for real databases.

| Package                                              | Description                                                                                          |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [`packages/dashboard`](packages/dashboard/README.md) | The library `@jentsch/quasar-dashboard` (installation, options, components, theming)                 |
| `packages/mock-backend`                              | `@jentsch/mock-backend`: MSW handlers, seeded in-memory DB and query engine of the Superset-like API |
| `apps/demo`                                          | Quasar app (`@quasar/app-vite`) that uses the library like a host would                              |
| [`backend`](backend/README.md)                       | Spring Boot library implementing the REST API on PostgreSQL/H2, sample data and a demo server        |
| `backend/examples/reporting-service`                 | Example host application: Flyway, separate warehouse connection, JWT roles, CORS, dataset rights     |
| `backend/examples/plain-spring-host`                 | Example host without Spring Boot: plain Spring 7, JPA, QueryDSL, Jetty, with a Quasar frontend       |

**Developer guide (German):** [`docs/developer-guide/`](docs/developer-guide/README.md) – integration, architecture,
components, stores, viz plugins, backend contract, testing and extension recipes.

**Backend handbook (German):** [`docs/backend-handbuch/`](docs/backend-handbuch/README.md) – the Spring Boot
library: REST reference, query engine, integration guide, best practices, working on the backend,
implementation details and architecture decisions.

**User guide (German):** [`docs/benutzerhandbuch/`](docs/benutzerhandbuch/README.md) – using the demo app: datasets,
chart builder, all viz types, dashboards, filters, step-by-step guides and FAQ.

**Integration guide (German):**
[`docs/integration-bestehende-anwendung.md`](docs/integration-bestehende-anwendung.md) – embedding the
dashboard into an existing application without Spring Boot (Spring Framework 7, JPA, QueryDSL, CXF,
Jetty; Vue with Quasar).

Further documents: [`docs/DECISIONS.md`](docs/DECISIONS.md) (ADRs and deviations from the SRS),
[`docs/IMPLEMENTATION_REPORT.md`](docs/IMPLEMENTATION_REPORT.md), [`CHANGELOG.md`](CHANGELOG.md),
[`docs/manueller-testplan.md`](docs/manueller-testplan.md) (German: manual test plan for the demo app with
the Spring Boot backend, 443 test cases).

**Project wiki (German):** [`wiki/`](wiki/index.md) – an LLM-maintained knowledge base that condenses
and cross-links the documents above, tracks contradictions and known issues. Its schema and
workflows are in [`wiki/CLAUDE.md`](wiki/CLAUDE.md); to browse it in Obsidian, open the repository root as vault (links point into `docs/` and the code) and exclude `node_modules`.

## Quick start

Requirements: Node ≥ 22, pnpm 12 (`corepack enable`); for the Spring Boot backend additionally a JDK 21
(Gradle comes with the wrapper).

```bash
pnpm install
pnpm dev                 # demo on http://localhost:9000 with the in-browser mock API
```

The demo runs completely in the browser: `.env.development` sets `VITE_MOCK_API=true`, so the MSW
service worker answers all `/api/v1` requests from a seeded, deterministic database (seed 42,
"now" = 2026-06-30 UTC). Changes are persisted in `localStorage`; `?mswReset` (or "Reset mock data" on
the start page) restores the seed. The mock backend is imported dynamically and is not part of a
production bundle built without mocks.

### With the Spring Boot backend

```bash
cd backend && ./gradlew :quasar-dashboard-backend-demo:bootRun          # terminal 1: API on :8080, H2, same sample data
VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm dev          # terminal 2: demo on :9000
```

PowerShell: `$env:VITE_MOCK_API = "false"; $env:QD_API_PROXY = "http://localhost:8080"; pnpm dev`.

The dev server forwards `/api` to the backend, so the browser stays on one origin and no CORS setup
is needed. Calling the backend directly with `VITE_API_BASE_URL=http://localhost:8080` works too; the
demo backend allows `http://localhost:9000` as CORS origin. The demo backend fixes "now" at
2026-06-30 like the mock backend, so both show the same numbers. Details:
[backend handbook, chapter 12](docs/backend-handbuch/12-am-backend-entwickeln.md).

Demo routes: `/datasets`, `/datasets/:id`, `/charts`, `/explore?chart=…|dataset=…`, `/dashboards`,
`/dashboards/:idOrSlug` (`?edit=1` for edit mode), `/playground` (all viz types with fixture data).

## Scripts

| Script                            | Description                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| `pnpm dev`                        | Demo dev server (library from source, HMR)                                                 |
| `pnpm lint` / `pnpm format:check` | ESLint (incl. `@intlify/vue-i18n/no-raw-text`) / Prettier                                  |
| `pnpm typecheck`                  | `vue-tsc --noEmit` / `tsc` for all packages                                                |
| `pnpm test`                       | Unit tests (mock backend, library, example frontend) and browser component tests (library) |
| `pnpm test:coverage`              | Library tests with v8 coverage and the NFR-8 thresholds                                    |
| `pnpm test:e2e`                   | Playwright E2E against the demo (starts the dev server)                                    |
| `pnpm test:e2e:host`              | Playwright E2E of the `plain-spring-host` example (frontend and backend)                   |
| `pnpm docs:screenshots`           | Runs the user guide walkthroughs and regenerates its screenshots                           |
| `pnpm build:lib`                  | Library build → `packages/dashboard/dist`                                                  |
| `pnpm size-check`                 | `dist/index.js` ≤ 250 kB gzip (run after `build:lib`)                                      |
| `pnpm build:demo:dist`            | Library build, then the demo built **against `dist`** (`QD_USE_DIST=true`)                 |

Backend (in `backend/`, Gradle wrapper):

| Command                                                       | Description                                                            |
| ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `./gradlew build`                                             | Compile (`-Werror`), all tests on H2 and embedded PostgreSQL, coverage |
| `./gradlew :quasar-dashboard-backend-demo:bootRun`            | Demo backend with the sample data on `http://localhost:8080/api/v1`    |
| `./gradlew publishToMavenLocal`                               | Publish the libraries to `~/.m2` for host projects                     |
| `./gradlew -p examples/reporting-service build`               | Build and test the example host application                            |
| `./gradlew -p examples/plain-spring-host build`               | Build and test the example host without Spring Boot                    |
| `pnpm --filter @jentsch/mock-backend export:backend-fixtures` | (repository root) export sample data and oracle cases to `backend/`    |

Update screenshot baselines: `pnpm --filter @jentsch/quasar-dashboard test:update-screenshots` (Vitest)
and `pnpm --filter demo exec playwright test --update-snapshots` (Playwright). Baselines are
platform specific (generated on Windows/Chromium).

## Tests

All results, reports and screenshots go to `test-results/`:

- `test-results/vitest-screenshots/` – a screenshot after every browser component test
- `test-results/coverage/` – coverage (HTML, lcov, JSON summary)
- `test-results/playwright-report/` – HTML report with a screenshot after every E2E test and
  screenshots of key steps; `test-results/playwright-artifacts/` – traces/videos of failures
- `test-results/*-junit.xml` – JUnit reports

**Library (Vitest 5, two projects).** `unit` runs in Node with `msw/node` (API client, stores, pure
viz functions, utils). `browser` runs in Chromium via `@vitest/browser-playwright` with
`vitest-browser-vue`: components against the MSW worker, `toMatchScreenshot` baselines for all viz
types (light/dark) and the main dialogs.

**E2E (Playwright).** The tests start their own dev server on port 9010 (`QD_E2E_PORT`), so a
running `pnpm dev` (port 9000, mock mode) is never reused. Variant: **`@msw/playwright`** (primary
variant of the SRS). The demo runs with
`VITE_MOCK_API=false`; the fixture `network` (`defineNetworkFixture`) answers API requests in the Node
process with the same handlers as the in-browser mock, using a fresh DB per test (fixture `db`), so
tests can inspect the server state directly. Per-test scenarios use `network.use(scenarios.serverError(…))`.
The fallback via `window.__qdMock` is still available in mock mode but not used by the tests.

Covered: E-01…E-20 of the SRS, axe checks of all main pages in light and dark mode (no serious or
critical violations), visual regression of every main page, and the NFR-4 timing (dashboard with 12
charts and 150 ms API latency). Firefox and WebKit are optional:
`QD_E2E_ALL_BROWSERS=true pnpm test:e2e` (requires `playwright install firefox webkit`; screenshot
baselines are Chromium only).

**Backend (JUnit 5, Gradle).** API tests with MockMvc for every endpoint, unit tests for time ranges
and SQL generation, and 86 oracle cases exported from the mock backend's query engine, compared row
by row. Everything runs on H2 and again on an embedded PostgreSQL 18 (no Docker). The build enforces
coverage (lines ≥ 90 %, branches ≥ 80 %); reports are in `backend/*/build/reports/`. See
[backend handbook, chapter 9](docs/backend-handbuch/09-testen.md).

Determinism: UTC everywhere, fixed "now" (`VITE_QD_NOW`), seeded data, chart animations off in tests
(`testMode`), CSS animations disabled in screenshots.

## Repository rules

- The library never imports from `apps/` or `mock-backend` (exception: `@jentsch/mock-backend/shared/time-range`,
  inlined at build time), enforced by ESLint.
- `grid-layout-plus` is only imported in `DashboardGrid.vue`, ECharts modules only in `viz/echarts.ts`.
- No hard-coded UI texts (DE/EN under the `qd` namespace, typed so a missing key does not compile).
- The mock backend is the specification of the REST contract. Contract changes go through the mock
  backend first, then the fixture export, then the Spring Boot backend (`./gradlew build` green).
- The backend compiles with `-Xlint:all -Werror` and has no code dependency on the JavaScript
  packages; design decisions are recorded in
  [backend handbook, chapter 14](docs/backend-handbuch/14-architekturentscheidungen.md).
- Conventional Commits.
