# Architecture Decision Records (short form)

Deviations from / clarifications of the SRS. Format: context → decision → consequence.

## ADR-001 Boilerplate is JavaScript, converted to TypeScript

- **Context:** The SRS assumes a `pnpm create quasar` boilerplate with TypeScript. The provided one is JavaScript
  (`quasar.config.js`, `jsconfig.json`, JS router) and has no Pinia store.
- **Decision:** After the mandated `git mv` to `apps/demo/`, the demo was converted to TS (`quasar.config.ts`,
  `tsconfig.json` extending `.quasar/tsconfig.json`, `build.typescript.strict: true`), and `src/stores/index.ts`
  (Pinia) was added. Boot files use `#q-app` (app-vite v3 API) instead of the older `#q-app/wrappers`.
- **Consequence:** `vue-tsc` type-checks the demo like the packages.

## ADR-002 Tool/library versions (verified with `pnpm view`, 2026-10-18)

| Package                                                         | SRS                    | Chosen                         | Reason                                                                                                                              |
| --------------------------------------------------------------- | ---------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `typescript`                                                    | ^5.9                   | `~5.9.3`                       | `typescript-eslint@8.71` peer is `<6.1`; TS 7 excluded by SRS.                                                                      |
| `msw`                                                           | ^2.10 (3 allowed)      | `^3.0.3`                       | `@msw/playwright@0.7.0` has peer `msw >= 3`. Handler API (`http`, `HttpResponse`, `delay`, `setupWorker`, `setupServer`) unchanged. |
| `vitest` / `@vitest/browser-playwright` / `@vitest/coverage-v8` | ^4.1 or ^5             | `5.0.5` (exact, same version)  | Latest; browser provider must match exactly.                                                                                        |
| `vitest-browser-vue`                                            | ^3                     | `^3.1.0`                       | peer `vitest ^4 \|\| ^5`.                                                                                                           |
| `pinia`                                                         | version of boilerplate | `^4.1.0` + `@vue/devtools-api` | Boilerplate ships none; `@quasar/app-vite@3.10` supports `^2 \|\| ^3 \|\| ^4`.                                                      |
| `vue-router`                                                    | ^4 (peer)              | `^5.0.6` (demo), peer `>=4 <6` | Boilerplate ships v5 (app-vite 3 requires `>= 5`). Library peer range widened accordingly.                                          |
| `vite`                                                          | as demo                | `^8.3.4`                       | Same major as `@quasar/app-vite@3.10.3` (rolldown based).                                                                           |
| `eslint`                                                        | from boilerplate       | `^10`                          | Boilerplate. `typescript-eslint` and `@intlify/eslint-plugin-vue-i18n@4.5` support ESLint 10.                                       |

## ADR-003 Root ESLint config without `@quasar/app-vite/eslint`

- **Context:** The boilerplate ESLint config imported `@quasar/app-vite/eslint`, which only exists inside `apps/demo`.
- **Decision:** One root flat config (`eslint.config.js`) for the whole workspace: `@eslint/js`, `typescript-eslint`,
  `eslint-plugin-vue` (`flat/recommended`), `@intlify/vue-i18n/no-raw-text: error` for library components,
  `no-restricted-imports` for `grid-layout-plus`/`echarts`/mock backend in the library, Prettier skip-formatting.
  Ignores formerly provided by the Quasar plugin (`.quasar`, `dist`, …) are listed explicitly.

## ADR-004 Quasar v3 environment variables

- **Context:** `@quasar/app-vite` v3 exposes only `QCLI_*` variables by default and only reads `.env` / `.env.local`
  (no automatic `.env.<mode>` files).
- **Decision:** `build.env.clientPrefix = 'VITE_'`; `build.env.file` loads `.env.development` in dev and `.env.e2e`
  when `QD_ENV=e2e`. Process environment variables override file values (Playwright `webServer.env`).

## ADR-005 Prettier style

- The boilerplate's Prettier config (`semi: false`, `singleQuote`, `printWidth: 100`) is kept for the whole workspace;
  the SRS code snippets (with semicolons) are illustrative only.

## ADR-006 MSW 3 option rename

- MSW 3 renamed `onUnhandledRequest` to `onUnhandledFrame` (`server.listen`, `worker.start`). All SRS snippets using
  `onUnhandledRequest: 'error' | 'bypass'` use `onUnhandledFrame` with the same values.

## ADR-007 Type sharing between library and mock backend

- **Context:** The mock backend needs the API contract types owned by the library; the library re-exports
  `parseTimeRange` from the mock backend (`shared/time-range.ts`). Package dependencies in both directions would form
  a cycle.
- **Decision:** `packages/mock-backend/src/contract.ts` re-exports the library types **type-only** via a relative path
  (`export type * from '../../dashboard/src/types'`), so the mock backend has no runtime/package dependency on the
  library. The library depends on the mock backend only as a `devDependency` (tests) and bundles
  `shared/time-range.ts` (dependency free) into `dist`.

## ADR-008 Mock backend semantics not fixed by the SRS

- **Time range anchors:** sub-day units (`seconds|minutes|hours`) are relative to `now`, all other units to `today`
  (UTC midnight). `<n> <unit> later` is accepted as the counterpart of `ago`. A range with `since > until` is invalid.
- **Default `now`:** `createDb()` defaults to the fixed `SEED_NOW` (2026-06-30T00:00:00Z) – also in the demo – so the
  seed data (which ends at `SEED_NOW`) works with relative ranges like "Last week".
- **Series limit:** series columns are `columns[1:]` (the first column is the x axis); ranking by
  `series_limit_metric` (default: first metric), descending. Series with the same rank are ordered
  by their values ascending (NULL last), like the SQL backend's `ORDER BY 1 ASC NULLS LAST`; the
  values are compared as values, not as text (`9` before `10`).
- **Ordering:** without `orderby`, aggregated rows are sorted by their group keys ascending; NULLs always sort last.
  `orderby` on a metric that is not selected is computed as a hidden metric (not returned).
- **Extra filters** (`isExtra: true`) on columns the dataset lacks end up in `rejected_filters` (reason
  `not_in_datasource`) instead of causing a 422 – mirrors Superset and FR-NF-3.
- **Column values endpoint:** supports an additional optional `filters` parameter (URL encoded JSON `QueryFilter[]`)
  for cascading native filters; NULL values are not returned.
- **Chart ↔ dashboard linking:** `dashboards` in `POST/PUT /chart` is additive; the backend appends the chart item at
  the bottom of each new dashboard with the default size (big number 3×4, other charts 6×8). `Chart.dashboards` and
  `Dashboard.charts` are derived from the dashboard items.
- **Cache simulation:** identical queries without `force: true` are reported with `is_cached: true`.
- **`result_type: 'query'`** returns the pseudo SQL with empty `data` and `rowcount: 0`; `'samples'` always returns raw
  rows (all columns if metrics were requested) with `rowcount` before the limit.
- **CSV:** temporal values are written as ISO-8601 strings, CRLF line endings.

## ADR-009 Injectable clock for time range previews

- **Context:** The time range picker shows the resolved interval (FR-EX-6), computed on the client. The mock backend
  works with a fixed `now` (`SEED_NOW`), so a client using the real clock would preview different intervals.
- **Decision:** New option `QuasarDashboardOptions.now?: () => Date` (default `() => new Date()`). The demo sets it
  from `VITE_QD_NOW` (`.env.development`, `.env.e2e`), so preview and backend agree.

## ADR-010 E2E mocking variant

- `@msw/playwright@0.7.0` (`defineNetworkFixture`) works as specified (primary variant, §12.2). The demo runs with
  `VITE_MOCK_API=false`; a fresh `MockDb` per test is created in the Node process and can be inspected by the tests.
  `onUnhandledFrame: 'bypass'` lets dev-server module/asset requests through. The `window.__qdMock` fallback is still
  exposed in mock mode (`reset`, `use`, `resetHandlers`) for manual testing.

## ADR-011 Test tooling details

- `jsdom` is used (per-file `@vitest-environment jsdom`) for the markdown sanitizing unit test, because DOMPurify
  needs a DOM and the unit project runs in `node`.
- Browser tests serve `apps/demo/public/mockServiceWorker.js` via `publicDir`; the worker fixture only errors on
  unhandled `/api/` requests (Vite module requests share the origin).
- Vitest 5 treats hook arguments like fixtures, so hooks destructure their context (`afterEach(({ task }) => …)`).

## ADR-012 Lazy viz components

- **Context:** `@quasar/vite-plugin` aliases `quasar` to its client build while serving (also in Vitest), which touches
  `window` at import time. Importing viz plugins (and thus their SFCs) in the Node unit project failed.
- **Decision:** `VizPlugin.component` is a `defineAsyncComponent(() => import('./XChart.vue'))`. The registry,
  `buildQuery`, `transformProps` and stores stay free of UI imports (testable in Node), and the viz code is split into
  separate chunks of the library build.

## ADR-013 Table server pagination

- The engine reports `rowcount` after the limit for `result_type: 'full'` (§12.1). With server pagination the table
  therefore requests `page_length + 1` rows at `row_offset = page * page_length`; one extra row signals a further page.
  The total is not shown ("1–10" instead of "1–10 of N"). Page requests are issued by `TableChart` itself with the
  current native filters (provided via `QD_VIZ_EXTRA`).

## ADR-014 Table totals

- "Summenzeile" uses an additional query without group-by (like the pivot totals), so totals are correct for
  non-additive metrics (AVG, COUNT_DISTINCT). CSV export uses query 0.

## ADR-015 Explore details

- The builder renders the data of the last run; "customize" controls are merged on top immediately (no request).
  Data control changes mark the preview stale (`qd-stale`), Ctrl+Enter / "Chart aktualisieren" runs (captured on
  `window` in the capture phase so focused inputs do not swallow it).
- Viz type switch transfers only _set_ values of the shared controls (an empty value never overrides a required default).
- "Zu Dashboard hinzufügen → Neues Dashboard" first creates the dashboard (POST) and then saves the chart with
  `dashboards: [id]`; the backend appends the item.

## ADR-016 Loading indicator test id

- `QInnerLoading` forwards `data-testid` to a zero-size transition node, so loading overlays use a small wrapper
  (`QdLoadingOverlay`) that owns `data-testid="qd-loading"`.

## ADR-017 Viz rendering details

- Bar/line use a category x axis (dates formatted per time grain) for both temporal and categorical dimensions;
  series values are sorted naturally (NULL last) for stable legends; with several metrics and a series dimension the
  series name is `<value> · <metric>`.
- Pivot: one query per (row prefix × column prefix) grouping – Q0 rows∪cols, Q1 rows, Q2 cols, Q3 total and, with
  subtotals enabled, the intermediate prefixes. Subtotal/total cells therefore always use backend aggregation.
  Metrics are the innermost column (or row) header level; repeated row labels are visually merged.
- Heatmap colors use values normalized to 0..1 (whole heatmap / per x / per y); labels and tooltips show raw values.
- ECharts tooltips with custom formatters escape all data values (`utils/html.ts`), since ECharts renders formatter
  output as HTML (NFR-6).
- ECharts 6: `grid.containLabel` is deprecated; the default `outerBounds` handling is used instead.

## ADR-018 Dashboard view

- `DashboardGrid.vue` is the only importer of `grid-layout-plus`. It emits `update:layout` only at the end of a
  drag/resize (`layout-updated`), so every interaction is one undo step. Items are keyboard movable (arrows) and
  resizable (Shift+arrows) when focused in edit mode. Drops from the elements panel are mapped to grid cells by the
  adapter (`drop` event with `{ x, y }`); `x` is clamped so the item fits into the grid. The library compacts every
  layout it receives and reports that like a drag: such a report carries `{ record: false }` and is neither an undo
  step nor, on an untouched draft, an unsaved change (the store keeps a compacted baseline).
- Stacking below 600 px uses the _viewport_ width (Quasar `xs`), not the grid container width.
- Property changes (dialog) are staged in the edit draft and saved with "Speichern" (one `PUT /dashboard/{id}`);
  native filter configuration is saved immediately via `PUT /dashboard/{id}/filters` (FR-NF-1).
- The view store publishes the dashboard only after charts, datasets and `defaultToFirstItem` filter values are
  loaded, so lazily loaded items (IntersectionObserver) query with the final filter state.
- Auto refresh is paused while editing. Fullscreen uses the native Fullscreen API (no extra Quasar plugin needed).
- The URL state (`native_filters`) is written via the host router found on the app (`$router`) without importing
  vue-router; it can be disabled with `:sync-url="false"`. Writing it is no leaving: the dirty guard ignores route
  changes that only touch `native_filters` (`useDirtyGuard(…, { ignoreQueryKeys })`).

## ADR-019 Accessibility and dark-mode colors

- Quasar uses one brand palette for light and dark mode. No single primary color reaches 4.5:1 both as text on
  `#121212` and as background behind white text, so the _host_ supplies dark-mode tones (`--q-primary`,
  `--q-negative` under `body.body--dark`) and dark text on filled elements. The demo does this in `app.scss` and
  uses `$primary: #1565c0` (Material blue 800) in light mode; the README documents it for hosts.
- Library-owned colors (column flags, type icons, markdown links) have explicit dark-mode variants.
- Lists of actionable items (`QItem clickable`/`to`) get `role="none"` (or `menu` inside a `QMenu`) because Quasar
  gives such items the `button`/`link` role, which a `role="list"` parent must not own; list headers live outside
  the list.
- Removable chips are not clickable themselves; a text `<button>` inside the chip edits, the chip's remove icon
  removes (no nested interactive controls).
- E-20 runs axe (`wcag2a/aa`, `wcag21a/aa`) on all demo pages in light and dark mode and fails on any serious or
  critical violation. Chart canvases are excluded; they carry an `aria-label` and the "Daten anzeigen" table.

## ADR-020 Performance measurement (NFR-4)

- The E2E dev server serves unbundled modules: a cold full page load spends ~1.8 s before the first API
  request, which a production build does not. The NFR-4 test therefore warms up (loads every viz type
  once) and opens the 12-chart dashboard by in-app navigation; first/last chart times are measured in
  the page (`MutationObserver`, from the click) with 150 ms latency per request. Typical result:
  first chart ~0.8 s, all 12 charts ~1.1 s.
- The view store loads the dashboard and `GET /dashboard/{id_or_slug}/charts` in parallel (the mock,
  like Superset, accepts a slug for `/charts`), saving one round trip.

## ADR-021 Packaging

- `dist/style.css` contains the global `.qd-*` styles (imported by `src/index.ts`) and all component
  styles; hosts import it once (`@jentsch/quasar-dashboard/style.css`). `size-check` fails if the global
  styles are missing.
- `npm pack` contains `dist/` and, as npm always adds them, `package.json` and `README.md`.
- The regular dependencies grid-layout-plus, markdown-it and DOMPurify are bundled into
  `dist/index.js`. External are the peers and `vue-echarts`, a regular dependency that hosts install
  with the library. NFR-3 is measured on that file (≈ 161 kB gzip).
- Quasar components are compiled to deep imports (`quasar/src/components/...`) by `@quasar/vite-plugin`;
  hosts need a bundler that resolves them (Quasar CLI / Vite, as required by the SRS).

## ADR-022 Visual regression and cross-browser runs

- Playwright `toHaveScreenshot` runs once per main page plus EN/dark for E-17; dynamic texts
  ("last refreshed") are masked; chart animations are off via `VITE_QD_TEST_MODE`. Baselines are
  generated on Windows/Chromium (`snapshotPathTemplate` without platform suffix).
- Firefox and WebKit run as optional projects (`QD_E2E_ALL_BROWSERS=true`) with `ignoreSnapshots`.
- The E2E dev server uses its own port (9010, `QD_E2E_PORT`) instead of 9000 from the SRS: with
  `reuseExistingServer`, Playwright would otherwise reuse a running `pnpm dev` server in mock mode,
  whose in-page MSW answers instead of the network fixture.

## ADR-023 Dashboard view store lifecycle

- `useDashboardViewStore(key)` outlives the `QdDashboard` component (route changes). `load()` therefore
  starts from scratch: it leaves edit mode, unpublishes the previous dashboard (items unmount) and
  clears the chart states before loading. Previously, a revisit rendered the old dashboard at once;
  its items registered as visible (the lazy-loading observer disconnects after the first hit) and
  `load()` then reset their states, leaving them in "loading" forever (timing dependent).

## ADR-024 Extension points of the public API

SRS 4.2 lists the public exports; SRS 4.4 defines `VizType` as a closed union. Both made the
documented extension path (custom viz types, own backend, host-specific actions) depend on casts and
internal imports. Additions, all backward compatible:

- **More exports:** `ApiError`, `isApiError`, `isAbortError`, `ApiErrorKind`, `DashboardApi`,
  `listVizPlugins` and the types of composables, stores and native filters (`ChartDataStatus`,
  `RunStatus`, `ChartItemState`, `ChartFilterState`, …). Exported types are API; renaming them is a
  breaking change.
- **Open `VizType`:** `BuiltinVizType` holds the eight built-in names, `VizType` is
  `BuiltinVizType | (string & Record<never, never>)`, so custom names need no cast while editors
  still suggest the built-in ones. `VIZ_TYPES` lists only the built-ins; the chart list filter and
  labels come from the registry. The mock backend accepts every `viz_type` matching
  `^[a-z][a-z0-9_]{0,63}$` instead of a fixed list (the real backend decides which types it
  stores).
- **`descriptionKey` is rendered:** a caption below the control, linked with `aria-describedby`
  (group role on the control root). Built-in controls with non-obvious behavior got descriptions
  (`compare_lag`, `normalize_across`, `others_threshold`, `server_pagination`, `series_limit`).
- **Slots instead of forks:** `QdDashboard` (`header-actions`, `menu`, `item-menu`),
  `QdChartList` (`row-actions`), `QdDashboardList` (`actions`), `QdChartBuilder`
  (`header-actions`). Slots only add content after the built-in actions; removing or reordering
  built-in actions stays out of scope.

## ADR-025 Package scope `@jentsch`

- The SRS names the packages `@acme/quasar-dashboard` and `@acme/mock-backend` (placeholder scope).
  They are published as `@jentsch/quasar-dashboard` and `@jentsch/mock-backend`. All imports,
  aliases (`quasar.config.ts`, `tsconfig.json`), lint rules, log prefixes and documentation use the
  new scope; the API is unchanged.

## ADR-026 Spring Boot backend library

`backend/` contains a Java 21 / Spring Boot 4.1.1 library (Gradle 9.8, Kotlin DSL) that implements
the REST contract of chapter 11 on a JDBC database, plus the sample data and a demo app. The mock
backend stays the specification; 86 query cases exported from its engine
(`pnpm --filter @jentsch/mock-backend export:backend-fixtures`) are the oracle for H2 and an
embedded PostgreSQL 18.

- **SQL instead of in-memory evaluation:** a `QueryObject` becomes one parameterized statement
  (time filter → filters → time grain → `GROUP BY` → series limit as `JOIN` on a top-N subquery
  with `IS NOT DISTINCT FROM` → `ORDER BY` ordinals `NULLS LAST` → `LIMIT/OFFSET`). Dialect
  differences (time buckets, casts, `ILIKE`, collation) live in `SqlDialect`
  (`PostgresDialect`, `H2Dialect`).
- **String order:** the reference compares strings by code point. PostgreSQL sorts and compares
  string columns with `COLLATE "C"`; H2's default collation already is binary.
- **Ties:** the reference keeps the order of first appearance for rows with equal sort keys, which
  SQL cannot reproduce. The backend breaks ties with the group keys (ascending), so pages are
  deterministic. The oracle compares such results without order and rejects cases where
  `row_offset`/`row_limit` would split a tie group.
- **Saved metrics are SQL:** `expression` is embedded unchanged in the target database's SQL (the
  reference evaluates a small expression language). H2 therefore runs with
  `DATABASE_TO_LOWER=TRUE` so that unquoted names match the lower case columns.
- **Time:** timestamps are read as local date-times and returned as epoch milliseconds UTC,
  independent of the JVM time zone; relative ranges use `quasar-dashboard.fixed-now` or the system
  clock. Numbers are rounded to 15 significant digits like the reference.
- **Result cache:** LRU with TTL (default 5 minutes, 500 entries) keyed by dataset, result type,
  the query as sent and the resolved time bounds; `force: true` bypasses it. Changes to fact
  tables become visible after the TTL.
- **Scope:** databases and datasets are read-only in REST, as in the reference; hosts register
  them with `DatabaseRepository`/`DatasetRepository`. Authentication is left to Spring Security in
  the host application. Metadata JSON documents are stored as text (portable schema `qd_*`).
- **Details:** the individual backend decisions (BE-01 … BE-22) with context, alternatives and
  consequences are recorded in the backend handbook, chapter 14
  ([`docs/backend-handbuch/14-architekturentscheidungen.md`](backend-handbuch/14-architekturentscheidungen.md)).

## ADR-027 Write safety, query limits and CI

A code review found that concurrent edits silently overwrote each other, that a single request
could ask for unlimited rows, any number of queries and unlimited run time, that database messages
reached the client, that CSV exports could carry spreadsheet formulas and that nothing ran the
checks automatically. The contract changes go mock backend → fixtures → Java backend as usual.

- **Optimistic locking:** charts and dashboards carry `version`, incremented by every write
  (including the filters endpoint and a chart's append/delete effects on dashboards). A `PUT` may
  send the version it is based on; a mismatch is 409 with the field error `version`. Without
  `version` nothing is checked, so scripts and older clients keep working. `changed_on` is not
  usable as a version (fixed clock, millisecond resolution). The frontend sends the version on
  every save and keeps the new one from the response (BE-23).
- **Limits:** `row_limit` missing or `null` means the maximum (50,000) instead of "unlimited"; at
  most 100 queries per request; the Java backend cancels statements after `query.timeout` (30 s,
  504 `BACKEND_TIMEOUT_ERROR`) and caches only results up to 10,000 rows (BE-24).
- **Database errors** are answered with a reference only, the message is logged
  (`expose-database-errors` for development, BE-25).
- **Saved chart data** always runs on the chart's `datasource_id`; a saved `query_context` must name
  the same dataset. Dataset permission checks can therefore rely on the chart.
- **CSV:** text cells starting with `=`, `+`, `-`, `@`, tab or CR get a leading `'`; download file
  names are sanitized.
- **Example service:** the dataset filter matches paths below the context path and under the
  configured API prefix, refuses viewers when a query names no dataset and limits bodies to 1 MiB.
- **CI:** GitHub Actions run the frontend checks on Windows (the screenshot baselines are win32),
  the Gradle builds on Ubuntu, a fixture drift check, nightly E2E, dependency review and Dependabot.
