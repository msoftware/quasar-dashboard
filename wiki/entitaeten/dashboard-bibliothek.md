---
typ: entitaet
quellen:
  - README.md
  - docs/developer-guide/02-architektur.md
  - docs/DECISIONS.md (ADR-012, ADR-021, ADR-024)
  - packages/dashboard/vite.config.ts
  - packages/dashboard/package.json
aktualisiert: 2026-10-21
tags: [frontend, bibliothek, paket]
---

# Dashboard-Bibliothek `@jentsch/quasar-dashboard`

Die veröffentlichte Vue-3/Quasar-2-Bibliothek: Dataset-Browser, Chart-Builder, Chart-Liste,
Dashboards mit Raster-Layout und nativen Filtern. Sie spricht ein Superset-ähnliches REST-Backend an.
Ordner: `packages/dashboard`.

## Aufbau

| Schicht     | Ordner             | Aufgabe                                                                    |
| ----------- | ------------------ | -------------------------------------------------------------------------- |
| Typen       | `src/types/`       | Domänen-, Query-, API- und Viz-Typen                                       |
| API         | `src/api/`         | `fetch`-Client mit Timeout, Abbruch und `ApiError`                         |
| Utils       | `src/utils/`       | reine Funktionen (Format, Filterlogik, Raster, Pivot …)                    |
| Viz         | `src/viz/`         | Plugin-Registry, eingebaute Viz-Typen, ECharts-Registrierung               |
| Stores      | `src/stores/`      | Pinia-Setup-Stores (datasets, charts, dashboards, explore, dashboard-view) |
| Composables | `src/composables/` | `useChartData`, `useAutoRefresh`, `useNativeFilters` …                     |
| Komponenten | `src/components/`  | Seitenkomponenten `QdDatasetBrowser`, `QdChartBuilder`, `QdDashboard` …    |

Quelle: [Entwicklerhandbuch, Kap. 2](../../docs/developer-guide/02-architektur.md).

## Einbindung

`app.use(createQuasarDashboard(options))` stellt API-Client und Optionen per `provide` bereit, nutzt
Pinia und vue-i18n der Host-App und registriert ECharts sowie die eingebauten Viz-Typen. Die
Komponenten sind router-unabhängig und melden Navigation über Events.

## Öffentliche API

Nur was `src/index.ts` exportiert: Plugin, Seitenkomponenten, Composables, Stores, Viz-Registry
(`registerVizType`, `getVizPlugin`, `listVizPlugins`), Fehlertypen, Texte und Typen. Seit ADR-024
ist `VizType` offen, und Slots erlauben eigene Aktionen ohne Fork
([DECISIONS.md, ADR-024](../../docs/DECISIONS.md)).

## Build und Abhängigkeiten

- Peers: `vue`, `quasar`, `pinia`, `vue-i18n`, `echarts`, optional `vue-router`.
- Reguläre Abhängigkeiten: `vue-echarts`, `grid-layout-plus`, `markdown-it`, `dompurify`. Gebündelt
  werden `grid-layout-plus`, `markdown-it` und `dompurify`; `vue-echarts` bleibt extern
  ([vite.config.ts](../../packages/dashboard/vite.config.ts)). ADR-021 sagte bis 2026-10-21 etwas
  anderes ([Widersprüche, W-01](../analysen/widersprueche.md)).
- `dist/style.css` enthält alle Styles. `size-check` erlaubt höchstens 250 kB gzip für
  `dist/index.js`, aktuell etwa 161 kB.
- Viz-Komponenten sind `defineAsyncComponent` und landen in eigenen Chunks (ADR-012).

## Regeln

Importiert nie aus `apps/` oder dem Mock-Backend (Ausnahme Zeitbereichs-Grammatik),
`grid-layout-plus` nur in `DashboardGrid.vue`, ECharts nur in `viz/echarts.ts`, keine hartcodierten
Texte. Siehe [Abhängigkeitsregeln](../konzepte/abhaengigkeitsregeln.md).

## Siehe auch

- [Viz-Plugins](../konzepte/viz-plugins.md)
- [Native Filter](../konzepte/native-filter.md)
- [Dashboard-Layout](../konzepte/dashboard-layout.md)
- [REST-Vertrag](../konzepte/rest-vertrag.md)
- [Mock-Backend](mock-backend.md)
