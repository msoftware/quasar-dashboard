# Referenz: Quellcode-Karte

Jede Datei mit ihrer Aufgabe. Pfade relativ zu `packages/dashboard/src/`, sofern nicht anders angegeben.

## Einstieg

| Datei               | Aufgabe                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `index.ts`          | **öffentliche API** (einzige Quelle der Exporte); importiert die globalen Stile                                          |
| `plugin.ts`         | `createQuasarDashboard`: API bereitstellen, i18n einbinden, ECharts und Viz-Typen registrieren, Komponenten registrieren |
| `options.ts`        | `QuasarDashboardOptions`, `resolveOptions` (Standards)                                                                   |
| `keys.ts`           | Injection Keys, `ResolvedDashboardOptions`, Standard-Intervalle und -Zeilenlimit                                         |
| `styles/index.scss` | globale `.qd-*`-Stile und CSS-Variablen                                                                                  |

## `types/`

| Datei       | Inhalt                                                          |
| ----------- | --------------------------------------------------------------- |
| `domain.ts` | Dataset, Chart, Dashboard, Layout, native Filter                |
| `query.ts`  | Metriken, Filter, `QueryObject`, `QueryContext`, `QueryResult`  |
| `api.ts`    | Listen-Query, Antwortformen, Create-Payloads, Fehler-Body       |
| `viz.ts`    | Viz-Typen, Control-Konfiguration, `VizPlugin`, Parameter je Typ |

## `api/`

| Datei                                                                                     | Aufgabe                                                        |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `http-client.ts`                                                                          | fetch-Client: URL-Bildung, Header, Timeout, Abbruch, JSON/Blob |
| `errors.ts`                                                                               | `ApiError` (`status`, `kind`, `fieldErrors`), Normalisierung   |
| `query-string.ts`                                                                         | `q`-Kodierung (JSON), Dateiname aus `Content-Disposition`      |
| `endpoints/datasets.ts` · `charts.ts` · `dashboards.ts` · `databases.ts` · `chartData.ts` | typisierte Ressourcen                                          |
| `index.ts`                                                                                | `createDashboardApi`, Re-Exporte                               |

## `stores/`

| Datei               | Aufgabe                                                                                |
| ------------------- | -------------------------------------------------------------------------------------- |
| `datasets.ts`       | Dataset-Liste, Cache, Spaltenwerte                                                     |
| `charts.ts`         | Chart-Liste, Cache, CRUD, Duplizieren                                                  |
| `dashboards.ts`     | Dashboard-Liste, Cache, CRUD, Duplizieren, Veröffentlichen (optimistisch)              |
| `explore.ts`        | Chart-Builder: Parameter, Validierung, stale/dirty, Ausführen, Speichern               |
| `dashboard-view.ts` | Dashboard-Ansicht (Fabrik): Laden, Warteschlange, Filter, Bearbeitungsmodus, Undo/Redo |
| `index.ts`          | Re-Exporte                                                                             |

## `composables/`

| Datei                 | Aufgabe                                                  |
| --------------------- | -------------------------------------------------------- |
| `useDashboardApi.ts`  | `useDashboardApi`, `useDashboardOptions`                 |
| `useChartData.ts`     | Daten einer Chart-Konfiguration laden (mit Abbruch)      |
| `useAutoRefresh.ts`   | setTimeout-Kette, Pause bei verborgenem Tab              |
| `useNativeFilters.ts` | Filterwirkung je Chart                                   |
| `useCsvExport.ts`     | CSV-Download mit BOM                                     |
| `useDirtyGuard.ts`    | Leave-Dialog (Router-Guard, `beforeunload`)              |
| `useFormat.ts`        | Formatierung mit aktiver Locale                          |
| `useVizContext.ts`    | `TransformContext` für Viz-Komponenten, Metrik-Metadaten |

## `utils/`

| Datei               | Aufgabe                                                                 |
| ------------------- | ----------------------------------------------------------------------- |
| `format.ts`         | Zahlen- und Datumsformate, Zell-/Achsenformat, NULL-Label               |
| `native-filters.ts` | Filterwirkung, Kaskaden, Standardwerte, Leer-Prüfung                    |
| `grid.ts`           | Layout-Normalisierung, Standardgrößen, Tastatur-Nudge, `History` (Undo) |
| `pivot.ts`          | Gruppierungen und Umformung der Pivot-Tabelle                           |
| `colors.ts`         | Paletten, Interpolation, Kontrastfarbe                                  |
| `markdown.ts`       | markdown-it + DOMPurify                                                 |
| `csv.ts`            | Dateiname, BOM, Download                                                |
| `time-range.ts`     | Re-Export der Zeitbereichs-Grammatik                                    |
| `html.ts`           | `escapeHtml`                                                            |
| `clone.ts`          | tiefe Kopie auch reaktiver Objekte                                      |
| `id.ts` · `slug.ts` | IDs, `slugify`                                                          |

## `viz/`

| Datei                                                                                             | Aufgabe                                                                                       |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `registry.ts`                                                                                     | `registerVizType`, `getVizPlugin`, `listVizPlugins`                                           |
| `builtins.ts`                                                                                     | `BUILTIN_PLUGINS`, `registerBuiltinVizTypes`                                                  |
| `echarts.ts`                                                                                      | **einzige** ECharts-Registrierung (tree-shaken)                                               |
| `shared/query.ts`                                                                                 | `baseQuery`, `buildQueryContext`, `clean`, `datasourceId`                                     |
| `shared/params.ts`                                                                                | `commonDefaults`, `initialParams`, `transferParams`, `adaptParamsToDataset`                   |
| `shared/controls.ts`                                                                              | Control-Helfer und Standardabschnitte                                                         |
| `shared/validate.ts`                                                                              | Validierungshelfer                                                                            |
| `shared/operators.ts`                                                                             | Operatoren je Spaltentyp                                                                      |
| `shared/chart-options.ts`                                                                         | `TransformContext`, ECharts-Grundoptionen, Metrik-Namen/-Formate                              |
| `shared/xy.ts`                                                                                    | Query und Umformung für Balken/Linie                                                          |
| `<type>/index.ts` · `controlPanel.ts` · `buildQuery.ts` · `transformProps.ts` · `<Type>Chart.vue` | je Viz-Typ (`table`, `big_number`, `bar`, `line`, `pie`, `scatter`, `heatmap`, `pivot_table`) |

## `components/`

| Ordner / Datei                                                                                                                             | Aufgabe                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `common/QdEChart.vue`                                                                                                                      | Hülle um vue-echarts                                                      |
| `common/QdLoadingOverlay.vue` · `QdListSkeleton.vue` · `QdEmptyState.vue` · `QdErrorCard.vue`                                              | Zustände                                                                  |
| `common/QdResultTable.vue`                                                                                                                 | Ergebnistabelle                                                           |
| `common/QdColumnTypeIcon.vue`                                                                                                              | Typ-Symbol                                                                |
| `common/error-message.ts`                                                                                                                  | lokalisierte Fehlermeldungen                                              |
| `dataset/QdDatasetBrowser.vue` · `QdDatasetPreview.vue`                                                                                    | Datasets                                                                  |
| `explore/QdChartBuilder.vue`                                                                                                               | Builder-Layout, Speichern, CSV, Tastatur                                  |
| `explore/DatasetPanel.vue` · `VizGallery.vue` · `ControlPanel.vue` · `ExplorePreview.vue` · `ResultPane.vue` · `SaveChartDialog.vue`       | Builder-Bereiche                                                          |
| `explore/QdChartRenderer.vue`                                                                                                              | Darstellung eines Charts                                                  |
| `explore/QdChartList.vue`                                                                                                                  | Chart-Liste                                                               |
| `explore/controls/ControlRenderer.vue`                                                                                                     | Control-Typ → Eingabe                                                     |
| `explore/controls/MetricControl.vue` · `MetricEditorDialog.vue`                                                                            | Metriken                                                                  |
| `explore/controls/ColumnSelectControl.vue`                                                                                                 | Spaltenauswahl (inkl. Drop)                                               |
| `explore/controls/AdhocFilterControl.vue` · `FilterEditorDialog.vue`                                                                       | Filter                                                                    |
| `explore/controls/TimeRangeControl.vue`                                                                                                    | Zeitbereich                                                               |
| `explore/controls/OrderByControl.vue` · `ConditionalFormattingControl.vue` · `ColumnFormatsControl.vue` · `FormatSelect.vue`               | weitere Controls                                                          |
| `explore/controls/dnd.ts`                                                                                                                  | Drag-&-Drop-Formate                                                       |
| `dashboard/QdDashboard.vue`                                                                                                                | Dashboard-Seite: Kopf, Filterleiste, Raster, Editor, Refresh, URL-Zustand |
| `dashboard/QdDashboardList.vue` · `DashboardActions.vue` · `CreateDashboardDialog.vue`                                                     | Dashboard-Liste                                                           |
| `dashboard/DashboardGrid.vue`                                                                                                              | **einziger** grid-layout-plus-Import                                      |
| `dashboard/DashboardChartItem.vue` · `DashboardMarkdownItem.vue` · `MarkdownView.vue` · `MarkdownEditorDialog.vue` · `ChartDataDialog.vue` | Items                                                                     |
| `dashboard/ElementsPanel.vue` · `DashboardPropertiesDialog.vue` · `RefreshMenu.vue`                                                        | Editor und Refresh                                                        |
| `dashboard/context.ts` · `refresh.ts`                                                                                                      | Store-Injection, Intervall-Labels                                         |
| `filters/FilterBar.vue` · `NativeFilterControl.vue` · `FilterConfigDialog.vue` · `FilterIndicator.vue`                                     | native Filter                                                             |

## `i18n/`

| Datei      | Aufgabe                                     |
| ---------- | ------------------------------------------- |
| `en.ts`    | englische Texte, definiert `MessageSchema`  |
| `de.ts`    | deutsche Texte (typisiert gegen das Schema) |
| `index.ts` | `messages`, `QdLocale`, `OPERATOR_KEYS`     |

## Tests (`packages/dashboard/test/`)

| Pfad                                 | Inhalt                                                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `setup/node.ts` · `setup/browser.ts` | Test-Setup (MSW, Plugins, Screenshots)                                                          |
| `unit/*.test.ts`                     | API, Stores, Dashboard-Ansicht, Explore, Filter, Auto-Refresh, Markdown, i18n, Utils, Viz       |
| `browser/*.browser.test.ts`          | Datasets, Viz-Typen, Controls, Dashboard, Listen, Edit-Modus                                    |
| `browser/extensions.browser.test.ts` | Erweiterungspunkte nur über öffentliche Exporte: `ApiError`, eigener Viz-Typ, Hilfetexte, Slots |
| `browser/__screenshots__/`           | Baselines                                                                                       |

## Mock-Backend (`packages/mock-backend/src/`)

| Pfad                                                                     | Aufgabe                                                                                    |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `index.ts` · `browser.ts` · `node.ts` · `playwright.ts` · `scenarios.ts` | Einstiegspunkte                                                                            |
| `contract.ts`                                                            | Typen aus der Bibliothek (nur Typen)                                                       |
| `shared/time-range.ts`                                                   | Zeitbereichs-Grammatik (von der Bibliothek eingebettet)                                    |
| `db/prng.ts` · `schema.ts` · `seed.ts` · `store.ts`                      | Zufallsgenerator, DB-Schnittstelle, Seed, `createDb`                                       |
| `engine/aggregate.ts`                                                    | Query-Pipeline `executeQuery`                                                              |
| `engine/filters.ts` · `time.ts` · `sql.ts` · `csv.ts` · `errors.ts`      | Operatoren, Körnung, Pseudo-SQL, CSV, 422-Fehler                                           |
| `handlers/*.ts`                                                          | REST-Handler je Ressource, `chartData.ts` mit Cache-Simulation, `util.ts` (Fehler, Listen) |

## Demo-App (`apps/demo/`)

| Pfad                                                       | Aufgabe                                                                |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| `quasar.config.ts`                                         | Boot-Reihenfolge, Alias auf Library-Quellen (oder `dist`), Env-Dateien |
| `src/boot/i18n.ts` · `dark.ts` · `msw.ts` · `dashboard.ts` | Host-Integration (`dark.ts` merkt sich den Dunkelmodus)                |
| `src/pages/*.vue`                                          | Beispielseiten für jede Seitenkomponente                               |
| `src/css/app.scss` · `quasar.variables.scss`               | kontrastsichere Farben, Dark Mode                                      |
| `e2e/*.spec.ts` · `fixtures.ts` · `helpers.ts`             | Playwright-Tests                                                       |
| `playwright.config.ts`                                     | E2E-Konfiguration (Port 9010, Reports)                                 |
