---
typ: entitaet
quellen:
  - README.md
  - docs/developer-guide/02-architektur.md
  - docs/DECISIONS.md (ADR-012, ADR-021, ADR-024)
  - packages/dashboard/vite.config.ts
  - packages/dashboard/package.json
  - packages/dashboard/src/api/http-client.ts
  - docs/integration-bestehende-anwendung.md (10)
aktualisiert: 2026-11-15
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

### In einer vorhandenen App

Was beim Einbau in eine App zu beachten ist, die es schon gibt
([Anleitung, 10](../../docs/integration-bestehende-anwendung.md)):

- **Anmeldung über die Option `fetch`.** Der Client sendet `credentials: 'omit'`
  ([http-client.ts](../../packages/dashboard/src/api/http-client.ts)) und ruft `fetch` direkt auf.
  Cookies, CSRF-Header oder Token kommen deshalb nur über ein eigenes `fetch` mit;
  axios-Interceptoren der App greifen nicht. Die Antwort muss unverändert zurückgehen.
- **Voraussetzungen:** die Quasar-Plugins `Notify`, `Dialog`, `Loading`, `Dark`, Material Icons,
  vue-i18n im Composition-Modus, genau eine ECharts-Version im Bundle.
- **Rollen:** `QdDashboard` hat `:editable`, die Listen `QdDashboardList` und `QdChartList` haben
  seit 2026-11-15 `readonly`: Dann fehlt alles, was anlegt, ändert oder löscht; Öffnen und der
  CSV-Export bleiben ([Bekannte Probleme, P-08](../analysen/bekannte-probleme.md)). Beide blenden
  nur Bedienelemente aus, die Rechte setzt das Backend durch.
- **Charts ohne gespeicherten Chart:** `QdChartRenderer` mit `:params` aus
  `getVizPlugin(type).defaults()`. Ein Filter in `extra` auf eine Spalte, die das Dataset nicht hat,
  wird stillschweigend ignoriert (`rejected_filters`).

Ein vollständiges Beispiel mit Browser-Tests ist das Frontend von
[plain-spring-host](plain-spring-host.md); die Zusammenhänge erklärt
[Einbettung ohne Spring Boot](../konzepte/einbettung-ohne-spring-boot.md).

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
- [Demo-App](demo-app.md) und [plain-spring-host](plain-spring-host.md) als Hosts
