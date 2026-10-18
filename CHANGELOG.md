# Changelog

All notable changes to `@acme/quasar-dashboard` are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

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
- `@acme/mock-backend`: MSW handlers with a seeded in-memory database and query engine, error/latency
  scenarios, usable in the browser, in Node and with `@msw/playwright`.
