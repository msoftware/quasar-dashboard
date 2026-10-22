# Control-Panel: deklarative Einstellungen

Ein Plugin beschreibt seine Einstellungen **deklarativ** als Liste von Abschnitten. Der Builder rendert
daraus das Formular. Das Plugin enthält dafür keinen eigenen UI-Code.

## Aufbau

```ts
interface ControlPanelSection {
  titleKey: string // i18n-Schlüssel unter `qd.` (z. B. 'explore.sections.query')
  tab: 'data' | 'customize'
  controls: ControlConfig[]
}

interface ControlConfig {
  name: string // Schlüssel in params
  type: ControlType // siehe Tabelle unten
  labelKey: string // i18n-Schlüssel unter `qd.`
  descriptionKey?: string // Hilfetext unter dem Control (aria-describedby), Helfer controlDescription(name)
  required?: boolean // Stern am Label, nicht leerbar (Prüfung erfolgt in validate!)
  multiple?: boolean // columns/metrics
  columnKind?: 'groupby' | 'temporal' | 'numeric' | 'filterable' | 'all'
  options?: ControlOption[] // select/row_limit
  min?: number
  max?: number
  step?: number // number
  clearable?: boolean
  visibleWhen?: (params: ChartParams, ctx: { dataset: Dataset | null }) => boolean
  warningWhen?: (params: ChartParams) => string | null // i18n-Schlüssel unter `qd.` oder null
}

interface ControlOption {
  value: string | number | boolean
  labelKey?: string // i18n-Schlüssel unter `qd.` …
  label?: string // … oder fester Text (z. B. Zahlen)
}
```

### Tab `data` oder `customize`?

Die Wahl hat **Verhalten**, nicht nur Optik:

| Tab         | Wirkung einer Änderung                                                                                                 |
| ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| `data`      | ändert die Query → Vorschau wird „veraltet“, Ausführen nötig; wird beim Typwechsel und Dataset-Abgleich berücksichtigt |
| `customize` | nur Darstellung → `transformProps` rechnet sofort neu, kein Request                                                    |

Faustregel: Alles, was `buildQuery` liest, gehört in `data`.

## Control-Typen

| `type`                          | Wert in `params`              | Optionen                  | Hinweise                                                         |
| ------------------------------- | ----------------------------- | ------------------------- | ---------------------------------------------------------------- |
| `metrics`                       | `Metric[]`                    | `multiple`                | Chips + Editor; Drop von Spalten und Metriken                    |
| `metric`                        | `Metric \| null`              | –                         | eine Metrik                                                      |
| `columns`                       | `string[]`                    | `columnKind`              | Mehrfachauswahl, Drop von Spalten                                |
| `column`                        | `string \| null`              | `columnKind`, `clearable` | Einfachauswahl                                                   |
| `granularity`                   | `string \| null`              | `clearable`               | nur zeitliche Spalten                                            |
| `adhoc_filters`                 | `QueryFilter[]`               | –                         | Filter-Editor                                                    |
| `time_range`                    | `string`                      | –                         | Zeitbereichs-Picker                                              |
| `time_grain`                    | `TimeGrain \| null`           | `required`, `clearable`   | `PT1S` … `P1Y`                                                   |
| `orderby`                       | `OrderBy[]`                   | –                         | Metrik/Spalte + Richtung                                         |
| `row_limit`                     | `number`                      | `options`                 | Auswahl (10 … 50000)                                             |
| `select`                        | Optionswert                   | `options`                 |                                                                  |
| `checkbox`                      | `boolean`                     | –                         | `QToggle`                                                        |
| `number`                        | `number`                      | `min`, `max`, `step`      |                                                                  |
| `text`                          | `string`                      | –                         |                                                                  |
| `color_scheme`                  | Paletten-ID                   | –                         | kategorial; heißt der Control `linear_color_scheme`, sequenziell |
| `number_format` / `date_format` | `string`                      | –                         | Auswahl + freie Eingabe                                          |
| `conditional_formatting`        | `ConditionalFormattingRule[]` | –                         | Tabelle                                                          |
| `column_formats`                | `Record<string, string>`      | –                         | Format je Metrik (Tabelle)                                       |

`columnKind` filtert die angebotenen Spalten: `groupby` (Standard, `groupby: true`), `temporal`
(`is_dttm`), `numeric` (`type_generic === 0`), `filterable`, `all`.

## Helfer (`viz/shared/controls.ts`)

```ts
import {
  c,
  opt,
  timeSection,
  filtersSection,
  appearanceSection,
  temporalColumnVisible,
  LEGEND_POSITIONS,
  STACK_OPTIONS,
} from '../shared/controls'
```

| Helfer                                           | Ergebnis                                                                                                       |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `c(name, type, extra?)`                          | `ControlConfig` mit `labelKey = 'explore.controls.<name>'`                                                     |
| `controlDescription(name)`                       | Schlüssel `'explore.descriptions.<name>'` für `descriptionKey`                                                 |
| `opt(value, labelKey?)`                          | `ControlOption`; ohne Schlüssel wird der Wert angezeigt                                                        |
| `timeSection(grainVisibleWhen?, grainRequired?)` | Abschnitt „Zeit“: `granularity_sqla`, optional `time_grain_sqla`, `time_range`                                 |
| `filtersSection()`                               | Abschnitt „Filter“ mit `adhoc_filters`                                                                         |
| `appearanceSection({ legend?, dateFormat? })`    | Tab „Anpassen“: `show_title`, `color_scheme`, `number_format`, `date_format`, `show_legend`, `legend_position` |
| `temporalColumnVisible(...names)`                | `visibleWhen`: nur sichtbar, wenn einer der Controls eine zeitliche Spalte enthält                             |

### Beispiel

```ts
export const myControlPanel: ControlPanelSection[] = [
  {
    titleKey: 'explore.sections.query',
    tab: 'data',
    controls: [
      c('groupby', 'column', { required: true, columnKind: 'groupby' }),
      c('metric', 'metric', { required: true }),
      c('row_limit', 'row_limit', { options: [10, 50, 100].map((v) => opt(v)) }),
    ],
  },
  timeSection(temporalColumnVisible('groupby')), // Time Grain nur bei zeitlicher Dimension
  filtersSection(),
  {
    titleKey: 'explore.sections.chart',
    tab: 'customize',
    controls: [
      c('donut', 'checkbox'),
      c('inner_radius', 'number', {
        min: 0,
        max: 90,
        step: 5,
        visibleWhen: (p) => p.donut === true,
      }),
    ],
  },
  appearanceSection(),
]
```

> **i18n:** Für jeden Control-Namen muss `qd.explore.controls.<name>` existieren (DE und EN), für eigene
> Abschnitte der `titleKey`. Siehe [i18n](../10-theming-a11y-i18n.md#eigene-texte-ergänzen).

## Hilfetexte (`descriptionKey`)

Ein Control mit `descriptionKey` zeigt den Text als Hinweis unter der Eingabe. Er ist per
`aria-describedby` mit der Control-Gruppe verknüpft und wird so auch vorgelesen. Gedacht für
Einstellungen, deren Wirkung nicht aus dem Label hervorgeht:

```ts
c('others_threshold', 'number', {
  min: 0,
  max: 100,
  descriptionKey: controlDescription('others_threshold'), // 'explore.descriptions.others_threshold'
})
```

Eingebaute Hilfetexte: `compare_lag` (Big Number), `normalize_across` (Heatmap),
`others_threshold` (Pie), `server_pagination` (Tabelle), `series_limit` (Bar/Line/Scatter). Eigene
Plugins legen ihre Texte unter `qd.explore.descriptions.<name>` ab (DE und EN) oder verwenden einen
beliebigen anderen Schlüssel unter `qd.`.

## Warnungen (`warningWhen`)

`warningWhen` liefert für den aktuellen Formularzustand einen i18n-Schlüssel (unter `qd.`) oder
`null`. Der Text erscheint mit Warnsymbol unter dem Control (`role="status"`), **blockiert aber
nichts**: Anders als Validierungsfehler bleibt „Ausführen“ möglich. Eingebaut: `date_format` warnt,
wenn das Format gröber ist als das Zeitraster (`dateFormatTooCoarse` aus `utils/format.ts`,
`qd.explore.dateFormatTooCoarse`).

```ts
c('date_format', 'date_format', {
  warningWhen: (p) =>
    dateFormatTooCoarse(p.date_format as string | null, p.time_grain_sqla as TimeGrain | null)
      ? 'explore.dateFormatTooCoarse'
      : null,
})
```

## Standardwerte

`defaults()` liefert für **jeden** Control einen Wert. Neue Charts entstehen per
`initialParams(plugin, dataset)`:

- `defaults()` wird kopiert.
- `granularity_sqla` bekommt die Hauptzeitspalte des Datasets (`main_dttm_col`), falls leer.
- `viz_type` und `datasource` (`"<id>__table"`) werden gesetzt.

Nutze `commonDefaults()` für die gemeinsamen Parameter:

```ts
export function myDefaults(): Omit<MyParams, 'datasource' | 'viz_type'> {
  return {
    ...commonDefaults(),
    row_limit: 25,
    groupby: null,
    metric: null,
    donut: false,
    inner_radius: 40,
  }
}
```

## Validierung

`validate(params, dataset)` liefert eine Liste von Fehlern. Jeder Fehler gehört zu einem Control und
erscheint dort. Solange Fehler bestehen, ist „Ausführen“ gesperrt.

```ts
interface ValidationError {
  control: string // Name des Controls
  messageKey: string // i18n-Schlüssel unter `qd.`
  params?: Record<string, string | number>
}
```

Fertige Prüfungen (`viz/shared/validate.ts`):

| Funktion                                                  | Prüft                                                              | Fehlerschlüssel                                            |
| --------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| `validateMetrics(control, metrics, ds, required = true)`  | ≥ 1, eindeutige Labels, Metriken existieren/Aggregat passt zum Typ | `validation.atLeastOne`, `duplicateLabel`, `metricMissing` |
| `validateMetric(control, metric, ds, required = true)`    | genau eine, existiert                                              | `validation.exactlyOne`, `metricMissing`                   |
| `validateColumn(control, column, ds, required = true)`    | gesetzt, existiert                                                 | `validation.required`, `columnMissing`                     |
| `validateColumns(control, columns, ds, required = false)` | ggf. ≥ 1, alle existieren                                          | `validation.atLeastOne`, `columnMissing`                   |
| `validateUniqueLabels(control, metrics)`                  | Labels über mehrere Controls eindeutig                             | `validation.duplicateLabel`                                |
| `validateTimeRange(control, expr)`                        | Ausdruck parsebar                                                  | `validation.invalidTimeRange`                              |

Weitere vorhandene Schlüssel: `validation.minValue` (`{min}`), `numericOnly`, `maxLength`, `slugPattern`,
`valueRequired`.

```ts
export function validateMine(p: MyParams, ds: Dataset): ValidationError[] {
  const errors = [
    ...validateColumn('groupby', p.groupby, ds),
    ...validateMetric('metric', p.metric, ds),
    ...validateTimeRange('time_range', p.time_range),
  ]
  if (p.inner_radius < 0)
    errors.push({ control: 'inner_radius', messageKey: 'validation.minValue', params: { min: 0 } })
  return errors
}
```

## Typwechsel und Dataset-Wechsel

**Typwechsel** (`transferParams`): Übernommen werden

1. die gemeinsamen Controls (`adhoc_filters`, `granularity_sqla`, `time_range`, `time_grain_sqla`,
   `color_scheme`, `number_format`, `date_format`, `show_title`, `show_legend`, `legend_position`).
   Das gilt nur, **wenn der bisherige Typ sie anbietet** und ein Wert gesetzt ist.
2. alle Metriken aller `metric(s)`-Controls, verteilt auf die `metric(s)`-Controls des Ziels in
   Panel-Reihenfolge.
3. alle Spalten aller `column(s)`-Controls, verteilt auf passende Controls des Ziels (gemäß
   `columnKind`).

Damit dein Typ gut mit anderen zusammenspielt: Verwende die Standardnamen (`metrics`, `metric`,
`groupby`, `x_axis` …) und die Control-Typen `metric(s)`/`column(s)`.

**Dataset-Wechsel** (`adaptParamsToDataset`): Controls, deren Spalten, Metriken, Filter oder
Sortierungen im neuen Dataset fehlen, erhalten ihren Standardwert. Ihre Namen werden als Hinweis
angezeigt.
