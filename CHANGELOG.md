# Changelog

All notable changes to `@jentsch/quasar-dashboard` are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Package scope renamed from `@acme` to `@jentsch`: install and import
  `@jentsch/quasar-dashboard` (ADR-025). Replace `@acme/quasar-dashboard` in imports, `style.css` and
  `i18n/*` paths.

### Added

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
