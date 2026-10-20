# @jentsch/quasar-dashboard

Superset-like dashboards for **Quasar 2 / Vue 3**: dataset browser, chart builder ("Explore") with eight
viz types, dashboards with a drag & drop grid, native filters, auto refresh and CSV export. Frontend
only: the library talks to a Superset-like REST API (`/api/v1/...`). For development and tests, the
`@jentsch/mock-backend` package simulates that API with MSW.

The detailed developer guide (German) is in the repository under
[`docs/developer-guide/`](../../docs/developer-guide/README.md).

## Requirements

| Peer dependency | Version    | Notes                                                       |
| --------------- | ---------- | ----------------------------------------------------------- |
| `vue`           | `^3.5`     |                                                             |
| `quasar`        | `^2.17`    | Plugins **Notify, Dialog, Loading, Dark** must be enabled   |
| `pinia`         | `>=2.2 <5` | The host's Pinia instance is used                           |
| `vue-i18n`      | `>=10 <12` | Composition mode (`legacy: false`)                          |
| `echarts`       | `^6`       | Modules are registered by the library (tree-shaken)         |
| `vue-router`    | `>=4 <6`   | Optional; used for the leave guard and the URL filter state |

The library brings `vue-echarts`, `grid-layout-plus`, `markdown-it` and `dompurify` as regular dependencies.

## Installation

```bash
pnpm add @jentsch/quasar-dashboard echarts
```

`quasar.config.ts` of the host:

```ts
framework: {
  plugins: ['Notify', 'Dialog', 'Loading', 'Dark'],
},
boot: ['i18n', 'dashboard'], // i18n before dashboard
```

Boot file `src/boot/dashboard.ts`:

```ts
import { defineBoot } from '#q-app'
import { createQuasarDashboard } from '@jentsch/quasar-dashboard'
import '@jentsch/quasar-dashboard/style.css'

export default defineBoot(({ app }) => {
  app.use(createQuasarDashboard({ baseUrl: import.meta.env.VITE_API_BASE_URL ?? '' }))
})
```

The plugin merges its texts (namespace `qd`, German and English) into the host's vue-i18n instance. If
the host has no vue-i18n, pass `locale: 'de' | 'en'` and the plugin installs its own instance;
without either it throws an error that explains this.

### Options

| Option                     | Default            | Description                                                              |
| -------------------------- | ------------------ | ------------------------------------------------------------------------ |
| `baseUrl`                  | –                  | API origin, `''` for same origin                                         |
| `apiPrefix`                | `'/api/v1'`        | Path prefix of all endpoints                                             |
| `fetch`                    | `globalThis.fetch` | Injectable fetch implementation                                          |
| `headers`                  | –                  | Static request headers (no auth logic)                                   |
| `requestTimeoutMs`         | `30000`            | Timeout per request                                                      |
| `defaultRowLimit`          | `10000`            | Row limit of new charts                                                  |
| `refreshIntervals`         | 10 s … 24 h        | Auto refresh choices in seconds; a configured list replaces the defaults |
| `locale`                   | –                  | Only without host vue-i18n                                               |
| `registerGlobalComponents` | `true`             | Registers the `Qd*` page components globally                             |
| `now`                      | `() => new Date()` | Clock for time range previews (e.g. a fixed date for mock data)          |
| `testMode`                 | `false`            | Disables chart animations (deterministic screenshots)                    |

## Components

All page components are router independent: navigation happens via events, so the host decides
about routes.

| Component          | Props                                                                                            | Events                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `QdDatasetBrowser` | `pageSize?`                                                                                      | `select(id)`, `create-chart(id)`                                            |
| `QdDatasetPreview` | `datasetId`                                                                                      | `create-chart(id)`                                                          |
| `QdChartList`      | `pageSize?`                                                                                      | `edit(id)`, `create()`, `duplicated(chart)`, `deleted(id)`                  |
| `QdChartBuilder`   | `chartId?`, `datasetId?`, `vizType?`                                                             | `saved(chart)`, `leave-request()`                                           |
| `QdChartRenderer`  | `chartId?` (self-loading) or `params` + `results` (controlled), `extra?`, `title?`, `showTitle?` | `retry()`                                                                   |
| `QdDashboardList`  | `pageSize?`                                                                                      | `open(ref)`, `edit(ref)`, `created(dashboard)`                              |
| `QdDashboard`      | `dashboardId?` or `slug?`, `edit?`, `editable?`, `syncUrl?`                                      | `open-chart(id)`, `loaded`, `saved`, `edit-change(bool)`, `leave-request()` |

Example route component:

```vue
<template>
  <q-page padding>
    <qd-dashboard
      :slug="String(route.params.slug)"
      @open-chart="(id) => router.push({ name: 'explore', query: { chart: id } })"
    />
  </q-page>
</template>
```

Unsaved changes in the chart builder and in the dashboard editor are guarded: route changes (if the
host uses vue-router) and closing the tab ask for confirmation.

## Composables, stores and extension points

- `useChartData`, `useAutoRefresh`, `useNativeFilters`, `useCsvExport`, `useDashboardApi`
- Pinia setup stores `useDatasetStore`, `useChartStore`, `useDashboardStore`, `useExploreStore` and the
  per-dashboard factory `useDashboardViewStore(key)`
- `qdMessages` (texts), all domain/API/viz types (`Dataset`, `Chart`, `Dashboard`, `QueryContext`, …)
  and the types of composables, stores and native filters (`RunStatus`, `ChartItemState`, …)
- `ApiError`, `isApiError`, `isAbortError` and the `DashboardApi` type
- Slots for own actions: `QdDashboard` (`header-actions`, `menu`, `item-menu`), `QdChartList`
  (`row-actions`), `QdDashboardList` (`actions`), `QdChartBuilder` (`header-actions`)
- Custom viz types: `registerVizType(plugin)` with a declarative control panel, `defaults`, `validate`,
  a pure `buildQuery(params, extra)` and a (lazy) component that receives
  `{ params, results, width, height, dataset }` (declare all of them as props). Custom type names need
  no cast (`VizType` is open). `getVizPlugin(type)` / `listVizPlugins()` return registered plugins.
  Controls may set `descriptionKey` for a help text below the input.

```ts
import { defineAsyncComponent } from 'vue'
import { registerVizType } from '@jentsch/quasar-dashboard'

registerVizType({
  type: 'gauge',
  labelKey: 'myApp.viz.gauge',
  icon: 'speed',
  controlPanel: [/* sections with controls */],
  defaults: () => ({/* params */}),
  validate: () => [],
  buildQuery: (p, extra) => [/* QueryObject */],
  component: defineAsyncComponent(() => import('./GaugeChart.vue')),
})
```

## Theming and accessibility

- All styles are prefixed with `.qd-`; colors come from Quasar's CSS variables (`--q-primary`, …), so the
  host's branding applies. Dark mode follows `$q.dark` (ECharts theme included).
- Success and error messages use `Notify` types `positive`/`negative` (white text). Quasar's default
  `$positive: #21ba45` has too little contrast; use e.g. `$positive: #2e7d32` (Material green 800).
- Contrast: Quasar uses one brand palette for both modes. For WCAG AA (≥ 4.5:1) the host should
  use a primary that works with white text (e.g. `#1565c0`) and lighter tones in dark mode, for example:

  ```scss
  body.body--dark {
    --q-primary: #90caf9;
    --q-negative: #ef9a9a;
    .bg-primary.text-white,
    .bg-negative.text-white {
      color: rgba(0, 0, 0, 0.87) !important;
    }
  }
  ```

- Keyboard: every control is reachable; grid items in edit mode move with the arrow keys and resize
  with Shift+arrow keys; every chart has an `aria-label` and a "show data" table alternative.

## API contract

Superset-like, not Superset-compatible: JSON instead of Rison in `q`, JSON objects instead of JSON
strings for `params`/`position_json`/`json_metadata`, no auth. Endpoints: `dataset`, `chart`, `dashboard`
(including `/{id_or_slug}/charts` and `/{id}/filters`), `database` and `POST /chart/data` with a
`QueryContext` (`result_type` `full|samples|query`, `result_format` `json|csv`). Errors are normalized to
`ApiError` (`status`, `kind`: `http|network|timeout|abort`, field errors for 422).

## Bundle

`dist/index.js` (ESM), `dist/index.d.ts`, `dist/style.css`, `dist/i18n/{de,en}.js`. Viz components are
lazy chunks. Peers are external; `pnpm size-check` verifies `dist/index.js` ≤ 250 kB gzip (currently
about 161 kB, most of it interact.js via grid-layout-plus and markdown-it).
