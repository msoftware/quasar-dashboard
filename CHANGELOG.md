# Changelog

All notable changes to `@jentsch/quasar-dashboard` are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Security

- CSV exports prefix text cells starting with `=`, `+`, `-`, `@`, tab or CR with `'`, so
  spreadsheets do not run them as formulas; download file names are sanitized (mock and Spring Boot
  backend).
- Spring Boot backend: database errors are answered with `Database error (reference …)`; the message
  is logged with the same reference. `quasar-dashboard.expose-database-errors: true` restores the
  old behavior for development.
- Saved chart data (`GET /chart/{id}/data`) always runs on the chart's `datasource_id`; saving a
  chart whose `query_context` names another dataset is refused with 400.
- Example service: the dataset permission filter honors the servlet context path and
  `quasar-dashboard.api-prefix`, refuses viewers when a query names no dataset and limits query
  bodies to 1 MiB (413).

### Changed

- "Show title" (`show_title`) now has an effect: `QdChartRenderer` shows the chart name above the
  chart unless the option is off (prop `showTitle` defaults to `null` = follow the option; pass
  `false` or `true` to override). In dashboards the option controls the name in the tile header.
  The demo playground uses the renderer title instead of its own heading.
- `row_limit` missing or `null` now means the maximum of 50,000 rows instead of "unlimited"; a chart
  data request accepts at most 100 queries (400 above). The Spring Boot backend makes both
  configurable (`quasar-dashboard.query.max-row-limit`, `…max-queries-per-request`).
- Pie: a second query fetches the grand total. If `row_limit` cuts off slices of an additive metric
  (`SUM`, `COUNT`), the rest goes to "Others" and percentages refer to the whole.
- Big Number with trend queries the newest periods first (`orderby [[time, false]]`), so `row_limit`
  drops the oldest periods instead of the current one.
- `QdDashboard` frees its view store on unmount (`retainDashboardViewStore` /
  `releaseDashboardViewStore`); results of visited dashboards no longer stay in memory.
- `useExploreStore().init()` resolves `true`, or `false` when a later `init` / `changeDataset`
  superseded it.
- Spring Boot backend: the statement timeout `quasar-dashboard.query.timeout` now also applies to
  the value lists of filters (`GET /dataset/{id}/column/{column}/values`); they used to run without
  a limit. **For hosts that wire the beans by hand:** the constructor of `DatasetService` takes the
  `QueryExecutor` as a new fourth argument.

- Package scope renamed from `@acme` to `@jentsch`: install and import
  `@jentsch/quasar-dashboard` (ADR-025). Replace `@acme/quasar-dashboard` in imports, `style.css` and
  `i18n/*` paths.

### Added

- `ControlConfig.warningWhen`: non-blocking hint below a control. `date_format` warns when the
  format is coarser than the time grain (`dateFormatTooCoarse`).
- `QdDashboardList` and `QdChartList` have a prop `readonly` for users who may not change anything:
  no "New …" button, no edit, duplicate, publish and delete; opening a dashboard and the CSV export
  of a chart stay, and the name of a chart is text instead of a link into the chart builder. The
  prop hides controls only, the backend enforces the rights.
- Optimistic locking: charts and dashboards carry a `version` that every write increments. A `PUT`
  (chart, dashboard, dashboard filters) may send the version it is based on; if someone else saved
  meanwhile, the server answers 409 instead of overwriting. The frontend sends the version and
  shows "Someone else changed this in the meantime" (`qd.errors.staleVersion`). **Migration** for
  hosts that manage the schema themselves (`initialize-schema: never`):
  `ALTER TABLE qd_chart ADD COLUMN IF NOT EXISTS version BIGINT DEFAULT 1 NOT NULL;` and the same for
  `qd_dashboard`. With `initialize-schema: always` the library adds the columns on startup (ADR-027).
- Spring Boot backend: statement timeout `quasar-dashboard.query.timeout` (default 30 s, 504
  `BACKEND_TIMEOUT_ERROR`); the result cache skips results above
  `quasar-dashboard.cache.max-rows-per-entry` (default 10,000 rows).
- CI with GitHub Actions: frontend checks and tests on Windows, Gradle builds of library, demo and
  example service, fixture drift check, nightly E2E, dependency review and Dependabot.
- Spring Boot backend library in `backend/` (Java 21, Spring Boot 4.1.1, Gradle Kotlin DSL): the
  complete REST contract with a SQL query engine for PostgreSQL and H2, auto-configuration,
  sample data module and a demo app; verified against 86 cases of the mock engine (ADR-026).
- Backend handbook (German) in `docs/backend-handbuch/`: REST reference with examples, query engine,
  code architecture, a step-by-step integration guide (Flyway, separate analytics database,
  Spring Security, CORS, dataset permissions), extension, testing, best practices and FAQ.
- Guide (German) `docs/integration-bestehende-anwendung.md`: embedding the dashboard into an existing
  application without Spring Boot (Spring Framework 7, JPA/Hibernate, QueryDSL, CXF, Jetty): the
  library's beans wired by hand in an own `DispatcherServlet`, a PostgreSQL reporting database managed
  by Liquibase, an access interceptor for the application's own login, an export job based on
  QueryDSL, and the frontend steps for an existing Quasar app.
- Example host application `backend/examples/plain-spring-host`: the guide above as a tested project
  without Spring Boot (Spring Framework 7.0.8, Hibernate 7.4, QueryDSL 7.7, Jetty 12.1, Liquibase),
  runnable with `./gradlew -p examples/plain-spring-host run`. 58 tests cover the servlet mapping, the
  Liquibase schema, the rights of readers and editors, the QueryDSL export (soft deletes, cache) and
  the error format, with H2 and with an embedded PostgreSQL as reporting database; built in CI.
- Frontend for that example (`backend/examples/plain-spring-host/frontend`): a Quasar app that
  stands for an existing application with the dashboard built in (session login with cookie and
  CSRF header, routes and menu by role, a reports page for readers, charts embedded in an existing
  page). The backend example got the matching session login (`/api/session`), serves the built
  frontend and tests a restart on PostgreSQL and on H2. 25 unit tests (Vitest) and 35 browser tests
  (Playwright, `pnpm test:e2e:host`) run frontend and backend together without mocks; nightly in CI.
  Its class `LowerCaseH2Database` lets Liquibase work on an H2 database with `DATABASE_TO_LOWER`
  across restarts (Liquibase assumes upper case names there and fails with "Table
  databasechangelog already exists").
- Backend handbook chapter 12 "Am Backend entwickeln": setup, Gradle build, demo app, dev proxy,
  debugging, PostgreSQL, sample data and oracle fixtures, change checklists, troubleshooting.
- Backend handbook chapters 13 "Implementierungsdetails" (wiring, compiler internals, value mapping,
  cache, metadata store, transactions, time, dialects, state) and 14 "Architekturentscheidungen"
  (22 decisions BE-01 … BE-22); the README describes the Spring Boot backend (quick start, Gradle
  commands, tests, repository rules).
- User guide: running the demo app with the demo server (Spring Boot backend), where changes are
  stored in each mode, resetting and FAQ entries.
- Developer guide: references to the Spring Boot backend (architecture, configuration, backend
  chapter, mock backend export, testing, contributing, FAQ).
- Demo app: `QD_API_PROXY` forwards `/api` of the dev server to a real backend (no CORS needed).
- Example host application `backend/examples/reporting-service`: the integration guide as a tested
  Spring Boot project (Flyway, warehouse routing, JWT roles, CORS, dataset permissions, DuckDB
  dialect), built against the library sources through a composite build.
- Backend libraries are published with `maven-publish` (`./gradlew publishToMavenLocal` or a company
  repository); `timestamptz` columns are read as instants.
- Mock backend: `export:backend-fixtures` exports the sample data and reference query results for
  backend oracle tests.
- Developer guide chapter 16 "Codeverständnis" (German): request and state flows traced through the
  code, idioms, invariants, known weak spots, debugging and an onboarding plan.
- User guide (German) for the demo app in `docs/benutzerhandbuch/`; its step-by-step guides and
  screenshots are generated by `pnpm docs:screenshots`.
- Public exports for `ApiError`, `isApiError`, `isAbortError`, `DashboardApi`, `listVizPlugins` and
  the types of composables, stores and native filters (ADR-024).
- `VizType` accepts custom type names without a cast; `BuiltinVizType` names the built-in ones. The
  chart list shows and filters custom types by their registered label.
- `ControlConfig.descriptionKey` is shown as help text below the control (`aria-describedby`);
  descriptions for comparison lag, heatmap normalization, pie threshold, server pagination and
  series limit.
- Extension slots: `QdDashboard` `header-actions`, `menu`, `item-menu`; `QdChartList`
  `row-actions`; `QdDashboardList` `actions`; `QdChartBuilder` `header-actions`.
- Mock backend: accepts any `viz_type` matching `^[a-z][a-z0-9_]{0,63}$`.

### Fixed

- Time range picker: switching to a taller mode in a low window no longer pushes "Apply" below the
  window; the menu repositions itself and only its content scrolls.
- "Unsaved changes" was asked without a change: after opening the chart builder on a dataset
  (`/explore?dataset=…`, a new chart now counts as changed once something beyond the dataset is
  set), when applying or saving filters in the dashboard editor (`useDirtyGuard` has a new option
  `ignoreQueryKeys`; `QdDashboard` ignores its own `native_filters`) and after the grid closed gaps
  of a saved layout on entering edit mode.
- Filter indicator: a time grain no longer counts as applied on charts without a time axis; it is
  listed as "not applicable" (new `RejectReason` `no_time_axis`) and leaves their query unchanged.
- "Duplicate label" names saved metrics by their verbose name, like the chip ("Count" instead of
  `count`).
- Chart builder: choosing the first dataset of a new chart applies the configured
  `defaultRowLimit`, like opening the builder on a dataset.
- Metric chips and the "Sort by" options show the verbose name of saved metrics and columns
  ("Total revenue" instead of `total_revenue`).
- Table: the column width is applied exactly (fixed table layout); before, the browser shrank the
  columns to their content.
- Dashboard editor: an element dropped near the right edge stays inside the grid instead of
  overlapping other tiles; a tile moved with the arrow keys can be undone (the grid's compaction no
  longer adds its own undo step, `update:layout` carries `{ record: false }` for it).
- Dataset, chart and dashboard lists no longer widen the page in narrow windows; wide tables scroll
  inside (`.qd-page-stack`).
- Time range picker: the mode buttons no longer overlap ("Custom" was cut off); the calendar opens
  at the month of `now()` (fixed date in the demo) instead of the real date.
- Chart and dashboard lists: a search or filter without hits says "No matching …" and offers a reset
  instead of "No charts yet".
- Required fields: floating labels carry " *" (e.g. X axis), an emptied dashboard title and a filter
  value left empty show "Required".
- Pivot table: rows and columns with the same column get their own message instead of "Duplicate
  label".
- Metric chips keep the focus after Alt+arrow; the dataset select replaces its text when typing
  instead of appending to the dataset name.
- Tooltips of bar, line, scatter, pie and heatmap show the full value like the table (compact
  numbers stay on axes, scale ends and heatmap cells).
- Filter indicator tooltip names time ranges and time grains ("Last year", "Quarter") instead of API
  values; `AppliedNativeFilter` has a new `filterType` field.
- Dataset preview: one data request on open (was sent twice, the first one aborted), thousands
  separators in the pagination, the dataset's time column is marked.
- Chart builder: the result meta info wraps below the tabs in a narrow preview; the dashboard in
  browser fullscreen has a page background instead of black; charts no longer get scrollbars from a
  canvas at its previous size (ResizeObserver loop).
- Dataset panel entries are buttons with a menu "Add to …" for the matching data controls: the
  keyboard alternative to drag & drop.
- Bar, line and heatmap merged x values with the same label (date format coarser than the time
  grain, seconds with the default format): later values silently overwrote earlier ones. Categories
  are now keyed by the raw value; the default format for `PT1S` shows seconds.
- Heatmap axes are sorted by the raw value (numbers numerically, NULL last) instead of as text.
- Chart builder: a slower earlier load could replace the chart the route shows, so "Overwrite" saved
  onto the wrong chart.
- Table with server pagination: fast paging could show an older page, failed page requests were
  silent, and every refresh jumped back to page 1.
- Saving a chart into a new dashboard left an empty dashboard behind when the chart save failed.
- Ctrl+Enter in the chart builder no longer swallows the key in dialogs and the host app.
- A chart of an unregistered viz type shows "The visualization type … is not registered" instead of
  a generic error.
- Cascading native filters: a parent filter on a column the child's dataset lacks left the child's
  value list empty (the values endpoint answers 422). The filter dialog only offers parents whose
  column exists in the child's dataset, drops unusable parents on save, and `cascadeFilters()` skips
  them in configurations saved earlier.
- Mock backend: with `series_limit`, series with the same rank were ordered by the JSON text of their
  values (`10` before `9`, `"A B"` before `"A"`), unlike the Spring Boot backend. Ties are now broken
  by the values ascending, NULL last; a new oracle case covers it.
- Backend: without a `JsonMapper` bean in the host application the auto-configuration failed to
  start, because the fallback asked for a mapper and only found its own bean; it now creates a
  plain `JsonMapper` in that case.
- Backend: with `quasar-dashboard.fixed-now` the result cache never expired entries by time, because
  it used the fixed clock; the time to live is now measured with the system clock.
- Backend: two concurrent requests saving a dashboard with the same new slug answered 500
  (`GENERIC_DB_ENGINE_ERROR`) for the second one; it now gets the validation's 409.
- Saved metrics are shown with their verbose name (table headers, legends, axes, pivot) and their
  d3format (unless the chart has an explicit number format); axis ticks use a compact form
  ("1,8 Mio. €"), tables show full values instead of mixing "1,4 Mio." and "923.094,5".
- The legend is kept when switching from a table/big number/pivot to another viz type.
- Series with several metrics: NULL series last, metrics in their configured order.
- NULL dimension values are labelled "∅" everywhere (tables, pivot, charts).
- Reopening a dashboard in the same tab no longer leaves its charts in "loading".
- Heatmap scale shows its value range; pie labels wrap instead of being cut off; big number
  says "vs. previous period"; a disabled run button is no longer shown in warning color.
- Mock backend: sums/averages without floating point noise; pseudo SQL orders by the expression of a
  saved metric that is not selected.

## [0.1.0] – 2026-10-18

First release.

### Added

- Plugin `createQuasarDashboard(options)`: API client injection, i18n merge (`qd` namespace, DE/EN),
  ECharts registration (tree-shaken), global `Qd*` components.
- Typed REST client for the Superset-like API (`dataset`, `chart`, `dashboard`, `database`,
  `POST /chart/data`) with timeouts, abort and normalized `ApiError`.
- Pinia setup stores for datasets, charts, dashboards, the chart builder and one view store per
  dashboard (undo/redo, request queue with max. 6 parallel queries, native filter state).
- Dataset browser and preview (columns, metrics, paged raw data with ad-hoc filters and time range).
- Chart builder with declarative control panels, drag & drop of metrics/columns, validation,
  stale-result hint, result/query/samples tabs, "save" / "save as" (optionally into dashboards).
- Viz types: table (server pagination, totals, conditional formatting), big number (trend,
  comparison, sparkline), bar, line, pie/donut, scatter, heatmap, pivot table (correct totals and
  subtotals for non-additive metrics); `registerVizType` for custom types.
- Dashboards: list (cards/table), view and editor with a 12-column grid (drag/resize, keyboard
  move/resize, undo/redo), markdown blocks (sanitized), title overrides, properties, fullscreen.
- Native filters: value, numeric range, time range, time grain and time column filters, scopes,
  dependent (cascading) filters, required filters, default-to-first-item, URL state.
- Auto refresh (configurable intervals, paused in hidden tabs), CSV export (UTF-8 BOM),
  leave guard for unsaved changes.
- Dark mode, responsive layouts, WCAG 2.1 AA checks (axe) in light and dark mode.
- `@jentsch/mock-backend`: MSW handlers with a seeded in-memory database and query engine, error/latency
  scenarios, usable in the browser, in Node and with `@msw/playwright`.
