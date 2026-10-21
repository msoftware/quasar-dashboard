# 2. Architektur

## 2.1 Monorepo

```
quasar-dashboard/
├── packages/
│   ├── dashboard/        @jentsch/quasar-dashboard – die Bibliothek (wird veröffentlicht)
│   └── mock-backend/     @jentsch/mock-backend – MSW-Handler, In-Memory-DB, Query-Engine (privat)
├── apps/
│   └── demo/             Quasar-App, die die Bibliothek wie ein Host einbindet + E2E-Tests
├── backend/              Spring-Boot-Backend (Java 21, Gradle): Bibliothek, Beispieldaten, Demo-Server
├── docs/                 ADRs, Implementierungsbericht, dieses Handbuch, Backend- und Benutzerhandbuch
└── test-results/         Reports, Coverage, Screenshots (generiert)
```

Abhängigkeitsrichtung (per ESLint erzwungen):

```mermaid
flowchart LR
  demo[apps/demo] --> lib[@jentsch/quasar-dashboard]
  demo --> mock[@jentsch/mock-backend]
  lib -. nur shared/time-range .-> mock
```

Die Bibliothek importiert **nie** aus `apps/` oder dem Mock-Backend. Einzige Ausnahme ist die
Zeitbereichs-Grammatik `@jentsch/mock-backend/shared/time-range`. Sie wird beim Build in die Bibliothek
eingebettet, damit Client-Vorschau und Server-Logik garantiert identisch rechnen.

`backend/` gehört nicht zum pnpm-Workspace und hat keine Code-Abhängigkeit zu den JavaScript-Paketen.
Mit dem Frontend verbindet es nur der REST-Vertrag. Beispieldaten und erwartete Abfrageergebnisse
exportiert das Mock-Backend (`pnpm --filter @jentsch/mock-backend export:backend-fixtures`), damit
beide Backends nachweislich dieselben Zahlen liefern. Details:
[Backend-Handbuch](../backend-handbuch/README.md).

## 2.2 Schichten der Bibliothek

```mermaid
flowchart TB
  subgraph UI[Komponenten]
    pages[Seitenkomponenten<br/>QdDatasetBrowser, QdChartBuilder, QdDashboard …]
    inner[Interne Komponenten<br/>Controls, Grid, Filter, Dialoge]
    viz[Viz-Komponenten<br/>TableChart, BarChart … lazy geladen]
  end
  subgraph State[Zustand]
    stores[Pinia-Stores<br/>datasets, charts, dashboards, explore, dashboard-view]
    comp[Composables<br/>useChartData, useAutoRefresh …]
  end
  subgraph Logic[Reine Logik]
    plugins[Viz-Plugins<br/>controlPanel, buildQuery, transformProps]
    utils[utils<br/>format, native-filters, grid, pivot, time-range …]
  end
  api[API-Client<br/>fetch, Timeout, Abort, ApiError]
  backend[(REST-Backend<br/>/api/v1)]

  pages --> inner --> viz
  pages --> stores
  inner --> stores
  stores --> api
  comp --> api
  stores --> plugins
  viz --> plugins
  plugins --> utils
  stores --> utils
  api --> backend
```

| Schicht     | Ordner             | Aufgabe                                                       | Regeln                                                      |
| ----------- | ------------------ | ------------------------------------------------------------- | ----------------------------------------------------------- |
| Typen       | `src/types/`       | Domänen-, Query-, API- und Viz-Typen                          | keine Laufzeitlogik außer Konstanten                        |
| API         | `src/api/`         | `fetch`-Client, Endpunkte, Fehlernormalisierung               | kennt weder Vue noch Pinia                                  |
| Utils       | `src/utils/`       | reine Funktionen (Formatierung, Filterlogik, Raster, Pivot …) | keine Seiteneffekte, gut unit-testbar                       |
| Viz         | `src/viz/`         | Plugin-Registry, eingebaute Typen, ECharts-Registrierung      | `buildQuery`/`transformProps` sind rein                     |
| Stores      | `src/stores/`      | Pinia-Setup-Stores, Laden, Speichern, Editor-Zustand          | API über `useDashboardApi()`                                |
| Composables | `src/composables/` | wiederverwendbare reaktive Logik                              | ohne Komponentenbindung nutzbar                             |
| Komponenten | `src/components/`  | Quasar-UI                                                     | nur Quasar-Komponenten, `.qd-`-Klassen, i18n für alle Texte |

## 2.3 Plugin-Installation

```mermaid
sequenceDiagram
  participant App
  participant Plugin as createQuasarDashboard()
  App->>Plugin: app.use(plugin)
  Plugin->>Plugin: resolveOptions(options)
  Plugin->>App: provide(QD_API_KEY, createDashboardApi(client))
  Plugin->>App: provide(QD_OPTIONS_KEY, resolved)
  Plugin->>App: provide(QD_TEST_MODE, testMode)
  Plugin->>App: i18n: mergeLocaleMessage(de/en) oder eigene Instanz
  Plugin->>Plugin: registerECharts() – einmalig, tree-shaken
  Plugin->>Plugin: registerBuiltinVizTypes()
  Plugin->>App: app.component('QdDashboard', …) (optional)
```

Die Stores holen sich API und Optionen per `inject` auf App-Ebene. Darum funktionieren sie in
Komponenten, in anderen Stores und in eigenem Code, solange er im Kontext der App läuft.

## 2.4 Datenfluss im Chart-Builder

```mermaid
flowchart LR
  ui[Controls] -- setControl(name, value) --> params[(explore.params)]
  params --> validate[plugin.validate] --> errors[(errors / canRun)]
  params --> stale{{stale?<br/>Daten-Controls geändert}}
  run[Ausführen / Strg+Enter] --> bq[plugin.buildQuery] --> ctx[QueryContext]
  ctx --> api[POST /chart/data] --> results[(explore.results)]
  results --> comp[Viz-Komponente]
  params --> comp
  comp --> tp[transformProps] --> echarts[ECharts / QTable]
```

- **Daten-Controls** (Tab „Daten“) verändern die Query. Ändern sie sich, gilt die Vorschau als
  „veraltet“ (`stale`), bis erneut ausgeführt wird.
- **Anpassen-Controls** (Tab „Anpassen“) wirken nur auf die Darstellung: `transformProps` rechnet
  sofort neu, ohne Request.
- Ein laufender Request wird abgebrochen, sobald ein neuer startet (`AbortController`).

## 2.5 Datenfluss im Dashboard

```mermaid
sequenceDiagram
  participant D as QdDashboard
  participant S as useDashboardViewStore(key)
  participant API as REST
  participant I as DashboardChartItem
  D->>S: load(idOrSlug, { initialFilters })
  S->>API: GET /dashboard/{id} ‖ GET /dashboard/{id}/charts
  S->>API: GET /dataset/{id} (je Dataset, gecacht)
  S->>API: Werte für „Ersten Wert als Default“-Filter
  S-->>D: dashboard veröffentlicht (Items werden gerendert)
  I->>S: requestChart(itemId) sobald sichtbar (IntersectionObserver)
  S->>S: Warteschlange, max. 6 parallel
  S->>API: POST /chart/data (QueryContext inkl. nativer Filter)
  API-->>S: Ergebnis → chartStates[itemId]
  S-->>I: status success → Viz-Komponente rendert
```

- Jede Dashboard-Ansicht hat **ihren eigenen Store** (`qd-dashboard-view-<id|slug>`). Mehrere
  Dashboards können gleichzeitig angezeigt werden.
- Der Store überlebt Routenwechsel. `load()` beginnt deshalb immer von vorn (Bearbeitungsmodus
  verlassen, altes Dashboard ausblenden, Chart-Zustände leeren).
- Charts außerhalb des sichtbaren Bereichs werden erst geladen, wenn sie in die Nähe kommen
  (`rootMargin: 200px`).
- Native Filter werden je Chart zu `ExtraFormData` verrechnet (Scope, Dataset-Abgleich,
  Pflichtfilter) und an `plugin.buildQuery(params, extra)` übergeben.

## 2.6 Darstellungs-Pipeline einer Visualisierung

```mermaid
flowchart LR
  R[QdChartRenderer] -->|ResizeObserver| size[width/height]
  R --> P[getVizPlugin viz_type]
  P --> C[plugin.component<br/>defineAsyncComponent]
  C -->|props: params, results, width, height, dataset| VC[Viz-Komponente]
  VC --> ctx[useVizContext<br/>Locale, Dark, Metrik-Metadaten]
  VC --> TP[transformProps] --> E[QdEChart / QTable / Pivot]
```

`QdChartRenderer` kümmert sich um Lade-, Fehler- und Leerzustände und misst die verfügbare Größe. Die
Viz-Komponente ist dadurch schlank: Sie ruft `transformProps` auf und rendert das Ergebnis.

## 2.7 Grundprinzipien

| Prinzip                             | Umsetzung                                                                                                                                                              |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Router-unabhängig**               | Seitenkomponenten emittieren Events (`select`, `edit`, `open-chart` …). vue-router wird nie importiert; Leave-Guard und URL-Zustand nutzen `$router`, falls vorhanden. |
| **Host-Instanzen nutzen**           | Pinia und vue-i18n der App werden verwendet, nie eigene angelegt (Ausnahme: `locale`-Option ohne Host-i18n).                                                           |
| **Superset-ähnlicher Vertrag**      | Feldnamen und Semantik folgen Superset (`form_data`, `QueryContext`, `position_json`); Abweichungen sind im API-Client gekapselt.                                      |
| **Reine Funktionen**                | `buildQuery`, `transformProps`, `utils/*` haben keine Seiteneffekte und sind ohne DOM testbar.                                                                         |
| **Abbrechen statt ignorieren**      | Jede Datenanfrage hat einen `AbortController`; neue Anfrage oder Unmount bricht die alte ab.                                                                           |
| **Lazy Loading**                    | Viz-Komponenten sind eigene Chunks; Dashboard-Charts laden erst bei Sichtbarkeit.                                                                                      |
| **Kapselung von Fremdbibliotheken** | `grid-layout-plus` nur in `DashboardGrid.vue`, ECharts-Module nur in `viz/echarts.ts`.                                                                                 |
| **Keine hartcodierten Texte**       | Alle UI-Texte über i18n (`qd.*`), ESLint-Regel `@intlify/vue-i18n/no-raw-text`.                                                                                        |
| **Testbarkeit**                     | Jedes UI-Element hat ein `data-testid`; Uhr (`now`) und Animationen (`testMode`) sind injizierbar.                                                                     |

## 2.8 Öffentliche API vs. interne Module

Öffentlich ist **ausschließlich**, was `src/index.ts` exportiert:

```ts
export { createQuasarDashboard } from './plugin'
export type { QuasarDashboardOptions } from './plugin'
// Seitenkomponenten
export {
  QdDatasetBrowser,
  QdDatasetPreview,
  QdChartList,
  QdChartBuilder,
  QdChartRenderer,
  QdDashboardList,
  QdDashboard,
}
// Composables
export { useChartData, useAutoRefresh, useNativeFilters, useCsvExport, useDashboardApi }
// Stores
export { useDatasetStore, useChartStore, useDashboardStore, useExploreStore, useDashboardViewStore }
// Registry, Texte, Typen
export { registerVizType, getVizPlugin, listVizPlugins }
// Fehler, API- und Store-Typen (ADR-024)
export { ApiError, isApiError, isAbortError }
export type { ApiErrorKind, DashboardApi, RunStatus, ChartItemState, ChartFilterState /* … */ }
export { messages as qdMessages }
export * from './types'
```

Zusätzlich gibt es die Paket-Exporte `@jentsch/quasar-dashboard/style.css` und
`@jentsch/quasar-dashboard/i18n/de|en`.

Alles andere (Controls, Grid, Utils, `useDirtyGuard`, `useFormat` …) ist intern. Es
wird in diesem Handbuch beschrieben, damit du dich im Code zurechtfindest. Bei Änderungen am Code
kann es sich aber ohne Ankündigung ändern.

## 2.9 Build

- `vite build` im Library-Modus mit drei Einstiegen: `index`, `i18n/de`, `i18n/en`.
- Die Peers (`vue`, `quasar`, `pinia`, `vue-i18n`, `echarts`, `vue-router`) und `vue-echarts` (eine
  reguläre Abhängigkeit) bleiben extern. Die übrigen Abhängigkeiten (`grid-layout-plus`, `markdown-it`,
  `dompurify`) werden gebündelt.
- `vite-plugin-dts` erzeugt `dist/index.d.ts`. Die Zeitbereichs-Typen aus dem Mock-Backend werden
  dabei eingebettet.
- CSS landet gesammelt in `dist/style.css` (`cssCodeSplit: false`).
- Quasar-Komponenten werden vom `@quasar/vite-plugin` zu Deep-Imports
  (`quasar/src/components/…`). Die App braucht deshalb einen Bundler, der diese auflöst (Quasar
  CLI/Vite).
- `pnpm size-check` prüft `dist/index.js` ≤ 250 kB gzip (aktuell ca. 161 kB).

Weiter: [Konfiguration](03-konfiguration.md)
