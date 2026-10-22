# Referenz: i18n-Schlüssel

Alle Texte der Bibliothek liegen unter dem Namensraum `qd`. Quelle: `packages/dashboard/src/i18n/en.ts`
(definiert das Schema `MessageSchema`) und `de.ts` (muss das Schema erfüllen). Zur Laufzeit stehen sie
als `qdMessages.de` / `qdMessages.en` sowie über die Paket-Exporte
`@jentsch/quasar-dashboard/i18n/de|en` bereit.

## Struktur

| Abschnitt                                                     | Inhalt                           | Beispiele                                                                                                                                                                              |
| ------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `qd.common`                                                   | allgemeine Aktionen und Begriffe | `save`, `cancel`, `retry`, `loading`, `noResults`, `exportCsv`, `rowsPerPage`, `rowsOf`, `changedOn`, `chartCount` (Plural)                                                            |
| `qd.dataset`                                                  | Dataset-Browser und -Vorschau    | `title`, `searchPlaceholder`, `tabs.*`, `table.*`, `flags.{groupby,filterable,temporal}`, `types.*`                                                                                    |
| `qd.explore`                                                  | Chart-Builder                    | `untitled`, `run`, `stale`, `tabs.*`, `panes.*`, `result.*`, `datasetPanel.*`, `save.*`, `list.*`                                                                                      |
| `qd.explore.sections`                                         | Titel der Control-Abschnitte     | `query`, `time`, `filters`, `chart`, `appearance`, …                                                                                                                                   |
| `qd.explore.controls`                                         | **Label je Control-Name**        | `metrics`, `groupby`, `x_axis`, `time_range`, `row_limit`, `donut`, …                                                                                                                  |
| `qd.explore.descriptions`                                     | **Hilfetext je Control-Name**    | `compare_lag`, `others_threshold`, `series_limit`, …                                                                                                                                   |
| `qd.explore.options`                                          | Optionen von `select`-Controls   | `top`, `bottom`, `stackNone`, `labelPercent`, …                                                                                                                                        |
| `qd.explore.colorSchemes`                                     | Namen der Paletten               | `qdDefault`, `blues`, …                                                                                                                                                                |
| `qd.explore.metric` / `.filter` / `.conditional` / `.orderby` | Editoren                         | `add`, `aggregate`, `customLabel`, `empty`, …                                                                                                                                          |
| `qd.explore.viz.<type>`                                       | Name und Beschreibung je Viz-Typ | `bar.name`, `bar.description`, `markdown.name`                                                                                                                                         |
| `qd.explore.bigNumber` / `.pivot` / `.table`                  | typspezifische Texte             | `change` (Plural), `noPrevious`, `pivot.total`, `pivot.subtotal`                                                                                                                       |
| `qd.explore.others`, `scaleLow`, `scaleHigh`                  | Standardlabels der Charts        | „Sonstige“, „niedrig“, „hoch“                                                                                                                                                          |
| `qd.explore.dateFormatTooCoarse`                              | Warnung am Control `date_format` | Format gröber als das Zeitraster (`warningWhen`)                                                                                                                                       |
| `qd.dashboard`                                                | Liste, Ansicht, Editor           | `edit`, `saved`, `noItems`, `noItemsHint`, `noItemsEditHint`, `sort.*`, `newDialog.*`, `elements.*`, `item.*`, `markdown.*`, `propertiesDialog.*`, `leave.*`, `filterBar.*`            |
| `qd.filters`                                                  | Native Filter                    | `apply`, `resetAll`, `requiredHint`, `types.<filterType>`, `indicator.*`, `reasons.*`                                                                                                  |
| `qd.refresh`                                                  | Auto-Refresh                     | `menu`, `off`, `seconds`, `minutes`, `hours`, `lastUpdated`, `active`                                                                                                                  |
| `qd.errors`                                                   | Fehlermeldungen                  | `generic`, `network`, `timeout`, `notFound`, `conflict`, `staleVersion`, `validation`, `server`, `saveFailed`, `unknownVizType` (`{type}`)                                             |
| `qd.validation`                                               | Validierung                      | `required`, `duplicateLabel`, `exactlyOne`, `atLeastOne`, `numericOnly`, `invalidTimeRange`, `minValue`, `slugPattern`, `maxLength`, `columnMissing`, `metricMissing`, `valueRequired` |
| `qd.timeRange`                                                | Zeitbereichs-Picker              | Modi, Presets, Vorschau                                                                                                                                                                |
| `qd.aggregates`                                               | Namen der Aggregate              | `COUNT`, `SUM`, …                                                                                                                                                                      |
| `qd.operators`                                                | Namen der Filteroperatoren       | `eq`, `in`, `like`, `isNull`, `temporalRange`, … (Zuordnung `OPERATOR_KEYS`)                                                                                                           |
| `qd.grains`                                                   | Namen der Zeitkörnungen          | `PT1H`, `P1D`, `P1M`, …                                                                                                                                                                |
| `qd.a11y`                                                     | Bildschirmleser-Texte            | `chart`, `loading`, `typeIcon`                                                                                                                                                         |

## Platzhalter und Plural

- Platzhalter in geschweiften Klammern: `'Duplicate label "{label}"'` → `t('qd.validation.duplicateLabel', { label })`.
- Pluralformen mit `|` (vue-i18n): `chartCount: 'no charts | 1 chart | {n} charts'` →
  `t('qd.common.chartCount', n)`.

## Schlüssel aus Plugin-Konfigurationen

Plugins referenzieren Schlüssel **ohne** das Präfix `qd.`. Die Bibliothek ergänzt es:

| Feld                                 | Beispielwert                        | aufgelöster Schlüssel                  |
| ------------------------------------ | ----------------------------------- | -------------------------------------- |
| `VizPlugin.labelKey`                 | `explore.viz.pie.name`              | `qd.explore.viz.pie.name`              |
| (Beschreibung, automatisch)          | –                                   | `qd.explore.viz.<type>.description`    |
| `ControlPanelSection.titleKey`       | `explore.sections.chart`            | `qd.explore.sections.chart`            |
| `ControlConfig.labelKey` (via `c()`) | `explore.controls.donut`            | `qd.explore.controls.donut`            |
| `ControlConfig.descriptionKey`       | `explore.descriptions.series_limit` | `qd.explore.descriptions.series_limit` |
| `ControlOption.labelKey`             | `explore.options.labelPercent`      | `qd.explore.options.labelPercent`      |
| `ValidationError.messageKey`         | `validation.minValue`               | `qd.validation.minValue`               |

## Texte überschreiben oder ergänzen

```ts
i18n.global.mergeLocaleMessage('de', {
  qd: {
    dashboard: { edit: 'Anpassen' },
    explore: { controls: { my_control: 'Mein Control' } },
  },
})
```

`mergeLocaleMessage` führt tief zusammen. Die übrigen Texte bleiben erhalten.
