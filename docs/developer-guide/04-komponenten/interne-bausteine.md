# Interne Bausteine

Diese Komponenten und Hilfsfunktionen liegen unter `src/components/common/` und werden von allen
Bereichen genutzt. Sie sind **nicht** öffentlich exportiert. Wer die Bibliothek erweitert, sollte sie
aber verwenden, damit Zustände und Darstellung überall einheitlich bleiben.

## Komponenten

| Komponente         | Props                                                                                                                 | Events                | Zweck                                                                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `QdEChart`         | `option`, `label`                                                                                                     | –                     | Hülle um `vue-echarts` (`autoresize`, Canvas-Renderer, `notMerge`, Theme hell/dunkel, `role="img"` + `aria-label`). **Alle** ECharts-Visualisierungen nutzen sie. |
| `QdLoadingOverlay` | `label?`                                                                                                              | –                     | Lade-Overlay mit Spinner (`data-testid="qd-loading"`)                                                                                                             |
| `QdListSkeleton`   | `rows?` (5)                                                                                                           | –                     | Skeleton-Zeilen für Listen (`qd-loading`)                                                                                                                         |
| `QdEmptyState`     | `title`, `hint?`, `icon?`, `actionLabel?`, `actionIcon?`, `testid?`                                                   | `action`              | Leerzustand mit optionaler Primäraktion (`testid`, `testid-action`)                                                                                               |
| `QdErrorCard`      | `error`, `title?`, `retryable?`, `testid?`                                                                            | `retry`               | Fehlerkarte mit lokalisierter Meldung und „Erneut versuchen“ (`qd-chart-error`, `qd-retry`)                                                                       |
| `QdResultTable`    | `result`, `loading?`, `rowsNumber?`, `page?`, `rowsPerPage?`, `numberFormat?`, `dateFormat?`, `height?`, `maxHeight?` | `request(pagination)` | Ergebnistabelle (Vorschau, Ergebnis-Tab, „Daten anzeigen“); serverseitige Paginierung über `rowsNumber`, virtuelles Scrollen ab 500 Zeilen                        |
| `QdColumnTypeIcon` | `type: GenericDataType`                                                                                               | –                     | Typ-Symbol (`#`, `ABC`, Uhr, Schalter) mit `aria-label`                                                                                                           |

### Beispiel: Zustände in einer eigenen Komponente

```vue
<template>
  <div class="qd-my-widget">
    <qd-error-card v-if="status === 'error'" :error="error" @retry="refresh(true)" />
    <qd-empty-state
      v-else-if="status === 'success' && rows.length === 0"
      icon="search_off"
      :title="t('qd.common.noResults')"
    />
    <my-content v-else :rows="rows" />
    <qd-loading-overlay v-if="status === 'loading'" :label="t('qd.common.loading')" />
  </div>
</template>
```

## Fehlermeldungen: `errorMessage(error, t)`

`components/common/error-message.ts` übersetzt jeden Fehler in eine lokalisierte Meldung:

| Fehler                           | Schlüssel                                    |
| -------------------------------- | -------------------------------------------- |
| `ApiError` mit `kind: 'network'` | `qd.errors.network`                          |
| `ApiError` mit `kind: 'timeout'` | `qd.errors.timeout`                          |
| Status 404                       | `qd.errors.notFound`                         |
| Status 409                       | `qd.errors.conflict`                         |
| Status 400/422                   | `qd.errors.validation` (mit Server-Meldung)  |
| Status ≥ 500                     | `qd.errors.server` (mit Status)              |
| sonst                            | Meldung des Fehlers bzw. `qd.errors.generic` |

Nutze die Funktion für alle `Notify`-Meldungen, statt `error.message` direkt anzuzeigen.

## Composables für Komponenten (intern)

| Composable                                                  | Datei                             | Zweck                                                                                                                                                                                                |
| ----------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useVizContext(dataset?)`                                   | `composables/useVizContext.ts`    | `TransformContext` für Viz-Komponenten: Locale, Dark Mode, Animation, übersetzte Labels, Metrik-Metadaten des Datasets                                                                               |
| `useFormat()`                                               | `composables/useFormat.ts`        | Zahl-, Datums- und Wertformatierung mit der aktiven Locale                                                                                                                                           |
| `useDirtyGuard(dirty, { onLeaveRequest, ignoreQueryKeys })` | `composables/useDirtyGuard.ts`    | Leave-Dialog bei ungespeicherten Änderungen (Router-Guard + `beforeunload`); Route-Wechsel, die bei gleichem Pfad nur `ignoreQueryKeys` ändern, gelten nicht als Verlassen; liefert `confirmLeave()` |
| `useDashboardOptions()`                                     | `composables/useDashboardApi.ts`  | aufgelöste Plugin-Optionen                                                                                                                                                                           |
| `useDashboardView()`                                        | `components/dashboard/context.ts` | Store des umgebenden `QdDashboard`                                                                                                                                                                   |

## Hilfsfunktionen (`src/utils/`)

| Datei               | Wichtigste Exporte                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format.ts`         | `formatNumber(v, spec, locale)`, `formatCellNumber`, `formatAxisNumber`, `formatDate(v, spec, locale)`, `formatValue(v, coltype, opts)`, `NULL_LABEL`, `NUMBER_FORMATS`, `DATE_FORMATS`, `dateFormatForGrain` |
| `native-filters.ts` | `buildChartFilterState`, `toQueryFilters`, `cascadeFilters`, `defaultFilterValues`, `isEmptyFilterValue`, `isInScope`                                                                                         |
| `grid.ts`           | `normalizePosition`, `nudgeItem`, `defaultSize`, `bottomY`, `layoutKey`, `History`, Konstanten (`GRID_COLUMNS`, `ROW_HEIGHT`, `MIN_W`, …)                                                                     |
| `pivot.ts`          | `pivotGroupings(p)`, `buildPivot(p, results, labels)`                                                                                                                                                         |
| `colors.ts`         | `COLOR_SCHEMES`, `SEQUENTIAL_SCHEMES`, `categoricalColors`, `sequentialColors`, `interpolateColor`, `contrastText`                                                                                            |
| `markdown.ts`       | `renderMarkdown(source)` – markdown-it + DOMPurify                                                                                                                                                            |
| `csv.ts`            | `csvFilename`, `withBom`, `triggerDownload`, `timestamp`                                                                                                                                                      |
| `time-range.ts`     | Re-Export der Zeitbereichs-Grammatik (`parseTimeRange`, `isNoFilter`, `NO_FILTER`, `LAST_PRESETS` …)                                                                                                          |
| `html.ts`           | `escapeHtml` – für alle ECharts-Tooltips mit Daten                                                                                                                                                            |
| `clone.ts`          | `clone(v)` – tiefe Kopie auch reaktiver Proxies (JSON + `toRaw`)                                                                                                                                              |
| `id.ts`, `slug.ts`  | Item-/Metrik-IDs, `slugify`                                                                                                                                                                                   |

### Zahlenformate

`formatNumber` versteht eine d3-ähnliche Teilmenge und formatiert mit `Intl.NumberFormat` in der
aktiven Locale:

| Spec              | Beispiel (de)         | Beschreibung                                   |
| ----------------- | --------------------- | ---------------------------------------------- |
| `SMART_NUMBER`    | `1,4 Mio.` / `932,17` | kompakt; Werte < 1 mit 3 signifikanten Stellen |
| `,d`              | `1.680`               | ganzzahlig mit Gruppierung                     |
| `,.2f`            | `1.528.442,50`        | feste Nachkommastellen                         |
| `.1%`             | `62,5 %`              | Prozent (Wert 0,625)                           |
| `€,.2f` / `$,.2f` | `1.528.442,50 €`      | Währung                                        |
| `.3s`             | `1,53 Mio.`           | kompakt mit signifikanten Stellen              |

Tabellenzellen nutzen `formatCellNumber`: Bei `SMART_NUMBER` erscheint dort die volle Zahl, sodass eine
Spalte nicht „1,4 Mio.“ und „923.094,5“ mischt. Achsen nutzen `formatAxisNumber` mit kompakter Form
und Währung (`1,8 Mio. €`).

Datumsformate: `smart_date` (Datum, Uhrzeit nur wenn ≠ 00:00), `%Y-%m-%d`, `%d.%m.%Y`,
`%Y-%m-%d %H:%M:%S`, `%b %Y`, `%Y`. Achsen wählen je Zeitkörnung ein passendes Format
(`dateFormatForGrain`).
