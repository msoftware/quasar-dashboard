# 8. Visualisierungen – Plugin-Architektur

Jede Visualisierung ist ein **Viz-Plugin**: ein Objekt, das beschreibt, welche Einstellungen es gibt,
wie daraus Queries entstehen und wie das Ergebnis dargestellt wird. Builder, Renderer, Dashboard und
CSV-Export kennen nur diese Schnittstelle. Neue Typen lassen sich deshalb ohne Änderungen an den
Komponenten ergänzen.

- [Eingebaute Typen](eingebaute-typen.md) – die acht mitgelieferten Plugins im Detail
- [Control-Panel](control-panel.md) – deklarative Controls, Sichtbarkeit, Validierung
- [Eigenen Typ erstellen](eigenen-typ-erstellen.md) – vollständiges Beispiel

## Die Schnittstelle

```ts
interface VizPlugin<P extends ChartParams = ChartParams> {
  type: VizType // eindeutiger Schlüssel, steht in params.viz_type
  labelKey: string // i18n-Schlüssel unter `qd.` für den Namen
  icon: string // Material-Icon-Name (Galerie, Listen)
  controlPanel: ControlPanelSection[] // deklarative Controls
  defaults: () => Omit<P, 'datasource' | 'viz_type'> // Standardwerte aller Controls
  validate: (p: P, ds: Dataset) => ValidationError[] // Fehler je Control
  buildQuery: (p: P, extra: ExtraFormData) => QueryObject[] // Parameter → Queries
  component: Component // Darstellung, erhält VizComponentProps
  csvQueryIndex?: number // welche Query als CSV exportiert wird (Standard 0)
}
```

## Lebenszyklus eines Charts

```mermaid
flowchart TB
  reg[registerVizType plugin] --> gal[VizGallery listet Plugin]
  gal -->|Typ gewählt| init[initialParams: defaults + Dataset-Vorbelegung]
  init --> cp[ControlPanel rendert controlPanel]
  cp -->|setControl| params[(params)]
  params --> val[validate → errors, canRun]
  params --> bq[buildQuery params, extra]
  bq --> qc[QueryContext] --> api[POST /chart/data]
  api --> res[("QueryResult[]")]
  res --> comp[component: params, results, width, height, dataset]
  comp --> tp[transformProps → ECharts-Option / View-Model]
```

| Phase       | Wer ruft auf                                          | Erwartung an das Plugin                                                                |
| ----------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Galerie     | `VizGallery`                                          | `labelKey`, `icon`; Beschreibung unter `qd.explore.viz.<type>.description`             |
| Neuer Chart | `initialParams(plugin, dataset)`                      | `defaults()` liefert **alle** Controls mit Werten                                      |
| Typwechsel  | `transferParams(from, fromPlugin, toPlugin, dataset)` | Controls mit Standardnamen (`metrics`, `groupby`, `adhoc_filters` …) werden übernommen |
| Bearbeiten  | `ControlPanel` / `ControlRenderer`                    | `controlPanel` mit Abschnitten für Tab `data` und `customize`                          |
| Validieren  | `useExploreStore().errors`                            | `validate()` liefert Fehler mit `control`-Name und i18n-Schlüssel                      |
| Abfragen    | `buildQueryContext()`                                 | `buildQuery()` ist **rein** und berücksichtigt `extra`                                 |
| Darstellen  | `QdChartRenderer`                                     | `component` rendert aus `params` + `results`                                           |
| CSV         | `useCsvExport`                                        | `csvQueryIndex` zeigt auf die Detaildaten-Query                                        |

## Registry

```ts
import { registerVizType, getVizPlugin, listVizPlugins } from '@jentsch/quasar-dashboard'

registerVizType(myPlugin) // registriert oder ersetzt (gleicher type)
getVizPlugin('bar') // → VizPlugin | undefined
listVizPlugins() // alle registrierten Plugins in Registrierungsreihenfolge
```

- Die eingebauten Typen registriert das Plugin bei der Installation (`registerBuiltinVizTypes()`).
  Eigene Registrierungen gehören **danach** in den Code, z. B. in dieselbe Boot-Datei.
- Ein Plugin mit vorhandenem `type` **ersetzt** das eingebaute. So passt du einen Typ an, ohne die
  Bibliothek zu forken.
- Die Galerie zeigt die Plugins in Registrierungsreihenfolge.
- `component` wird mit `markRaw` gespeichert. Übergib eine Komponente oder
  `defineAsyncComponent(() => import('./MyChart.vue'))`; Letzteres ist empfohlen, weil jede
  Visualisierung dann ein eigener Chunk ist.

## Ordnerkonvention eines Typs

```
src/viz/<type>/
├── index.ts            Plugin-Objekt + Re-Exports
├── controlPanel.ts     <type>ControlPanel und <type>Defaults()
├── buildQuery.ts       build<Type>Query() und validate<Type>()
├── transformProps.ts   transform<Type>Props(params, results, ctx, …) – rein
└── <Type>Chart.vue     Komponente: ruft transformProps auf und rendert
```

`transformProps` ist **kein** Teil der Schnittstelle, sondern eine Konvention: Die Umrechnung von
Ergebnis zu Darstellung ist eine reine Funktion. Damit ist sie ohne DOM per Snapshot-Test prüfbar.

## Props der Viz-Komponente

```ts
interface VizComponentProps<P extends ChartParams = ChartParams> {
  params: P
  results: QueryResult[] // eine Antwort je Query aus buildQuery, gleiche Reihenfolge
  width?: number // verfügbare Größe in px (ResizeObserver des Renderers)
  height?: number
  dataset?: Dataset | null // für Metrik-Namen/-Formate, Spaltentypen
}
```

Die Komponente muss die volle Höhe ihres Containers nutzen (`height: 100%`) und ein
`data-testid="qd-viz-<type>"` tragen. Lade-, Fehler- und Leerzustände übernimmt der Renderer.

## `TransformContext`

Viz-Komponenten holen sich ihren Kontext über `useVizContext(() => props.dataset)` (intern):

```ts
interface TransformContext {
  locale: string // aktive vue-i18n-Locale (Intl-Formatierung)
  dark: boolean // $q.dark.isActive
  animation: boolean // false im testMode
  labels: { others; total; subtotal; low; high } // übersetzte Standardtexte
  metrics?: Record<string, { label: string; format: string | null }> // gespeicherte Metriken
}
```

Helfer in `viz/shared/chart-options.ts`:

| Funktion                                       | Zweck                                                                                                          |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `baseOption(p, ctx)`                           | gemeinsame ECharts-Grundlage: Animation, Farbpalette aus `color_scheme`, transparenter Hintergrund, ARIA aktiv |
| `legendOption(p, dark)`                        | Legende gemäß `show_legend`/`legend_position`, scrollbar                                                       |
| `gridOption(p)`                                | Ränder abhängig von Legende                                                                                    |
| `dimensionLabel(value, coltype, p, locale)`    | Achsen-/Legendenbeschriftung (Datum nach Format/Körnung, NULL → `∅`)                                           |
| `metricDisplayName(label, ctx)`                | Anzeigename (`verbose_name` gespeicherter Metriken)                                                            |
| `metricFormat(label, chartFormat, ctx)`        | Zahlenformat einer Metrik (siehe unten)                                                                        |
| `sharedMetricFormat(labels, chartFormat, ctx)` | gemeinsames Format mehrerer Metriken (Achsen)                                                                  |
| `coltypeOf(result, column)`                    | Spaltentyp aus der Antwort                                                                                     |

Weitere Bausteine in `viz/shared/`: `query.ts` (`baseQuery`, `buildQueryContext`, `clean`,
`datasourceId`), `params.ts` (`commonDefaults`, `initialParams`, `transferParams`,
`adaptParamsToDataset`), `validate.ts`, `controls.ts`, `operators.ts`, `xy.ts` (gemeinsame Logik von
Balken und Linie).

### Regel für Zahlenformate

1. Ein **eigenes Spaltenformat** (Tabelle: `column_formats`) gewinnt.
2. Ein **explizit gewähltes Chart-Format** (`number_format` ≠ `SMART_NUMBER`) gilt für alle Metriken.
3. Sonst gilt das **Format der gespeicherten Metrik** (`d3format`).
4. Sonst `SMART_NUMBER`.

Tabellenzellen zeigen bei `SMART_NUMBER` die volle Zahl, Achsen eine kompakte Form mit Währung.

## Regeln für Plugin-Autoren

- **Rein bleiben:** `buildQuery`, `validate` und `transformProps` haben keine Seiteneffekte, kein
  `Date.now()` und keine globalen Zustände.
- **`extra` respektieren:** Für Filter, Zeitspalte, Zeitbereich und Körnung immer `baseQuery(p, extra)`
  verwenden, damit native Dashboard-Filter wirken.
- **HTML escapen:** ECharts rendert Tooltip-Formatter als HTML. Datenwerte gehören durch
  `escapeHtml()`.
- **Keine Texte im Code:** Labels aus `ctx.labels` oder i18n, Metrik-Namen über `metricDisplayName`.
- **NULL einheitlich:** Dimensionen mit `null` als `∅` (`NULL_LABEL`) darstellen und ans Ende sortieren
  (`compareLabels`).
- **Dark Mode:** Farben für Achsen und Linien abhängig von `ctx.dark` wählen (`axisLabelColor`,
  `splitLineColor`).
- **ECharts-Module:** Die Bibliothek registriert Bar, Line, Pie, Scatter, Heatmap und die üblichen
  Komponenten. Andere Serien (z. B. `GaugeChart`) registriert dein Plugin selbst per `use()` aus
  `echarts/core`.
