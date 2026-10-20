# Datasets: `QdDatasetBrowser` und `QdDatasetPreview`

## `QdDatasetBrowser`

Tabelle aller Datasets mit serverseitiger Paginierung, Suche, Datenbank-Filter und Sortierung.

```vue
<qd-dataset-browser
  :page-size="25"
  @select="(id) => router.push({ name: 'dataset', params: { id } })"
  @create-chart="(id) => router.push({ name: 'explore', query: { dataset: id } })"
/>
```

### Props

| Prop       | Typ      | Standard | Beschreibung                         |
| ---------- | -------- | -------- | ------------------------------------ |
| `pageSize` | `number` | `25`     | Zeilen pro Seite (max. 100 laut API) |

### Events

| Event          | Payload | Auslöser                              |
| -------------- | ------- | ------------------------------------- |
| `select`       | `Id`    | Klick auf den Dataset-Namen           |
| `create-chart` | `Id`    | Aktion „Chart erstellen“ in der Zeile |

### Verhalten

- **Spalten:** Name, Datenbank, Schema, Anzahl Spalten, zuletzt geändert.
- **Suche:** 300 ms Debounce. Sie erzeugt den Listenfilter
  `{ col: 'table_name', opr: 'ct', value: <Text> }` (enthält, ohne Groß-/Kleinschreibung).
- **Datenbank-Filter:** Auswahl aus `GET /database/`, erzeugt `{ col: 'database', opr: 'eq' }`.
- **Sortierung und Paginierung:** serverseitig (`order_column`, `order_direction`, `page`,
  `page_size`).
- **Daten:** kommen aus `useDatasetStore().fetchList(q)`. Eine neue Suche bricht die laufende ab.

### `data-testid`

`qd-dataset-browser`, `qd-dataset-search`, `qd-dataset-database-filter`, `qd-dataset-table`,
`qd-dataset-link`, `qd-dataset-create-chart`, `qd-list-error`, `qd-loading`.

---

## `QdDatasetPreview`

Detailansicht eines Datasets in drei Bereichen:

1. **Spalten** – mit Typ-Symbol (`#` numerisch, `ABC` Text, Uhr temporal, Schalter boolesch) und
   Flags (gruppierbar / filterbar / zeitlich).
2. **Metriken** – gespeicherte Metriken mit SQL-Ausdruck (nur Anzeige) und Format.
3. **Datenvorschau** – Rohzeilen mit Ad-hoc-Filtern und Zeitbereich.

```vue
<qd-dataset-preview
  :dataset-id="Number(route.params.id)"
  @create-chart="(id) => router.push({ name: 'explore', query: { dataset: id } })"
/>
```

### Props und Events

| Name           | Art   | Typ            | Beschreibung                               |
| -------------- | ----- | -------------- | ------------------------------------------ |
| `datasetId`    | Prop  | `Id` (Pflicht) | anzuzeigendes Dataset                      |
| `create-chart` | Event | `Id`           | Schaltfläche „Chart aus Dataset erstellen“ |

### Datenvorschau im Detail

Die Vorschau sendet `POST /chart/data` mit Rohdaten-Query:

```ts
{
  columns: dataset.columns.map((c) => c.column_name), // alle Spalten
  metrics: null,                                      // keine Aggregation
  filters,                                            // Ad-hoc-Filter (UND-verknüpft)
  granularity: dataset.main_dttm_col,
  time_range,                                         // Standard 'No filter'
  row_limit: 100,
  row_offset: (page - 1) * 100,                       // serverseitige Paginierung
}
// result_type: 'samples'
```

- Ändern sich Filter oder Zeitbereich, beginnt die Vorschau wieder auf Seite 1.
- Die angezeigte Zeilenanzahl ist `rowcount` aus der Antwort, also die Gesamtzahl vor dem Limit.
- Der Filter-Editor ist derselbe wie im Chart-Builder (`AdhocFilterControl`, siehe
  [Chart-Builder](chart-builder.md#filter-adhocfiltercontrol)).

### `data-testid`

`qd-dataset-preview`, `qd-dataset-title`, `qd-create-chart`, `qd-preview-tab-columns`,
`qd-preview-tab-metrics`, `qd-column-list`, `qd-column-item`, `qd-metric-list`,
`qd-preview-rowcount`, `qd-dataset-error`, `qd-preview-error`, `qd-empty-result`.

### Eigene Dataset-Seiten bauen

Brauchst du eine eigene Darstellung, nutze den Store direkt:

```ts
import { useDatasetStore } from '@jentsch/quasar-dashboard'

const datasets = useDatasetStore()
const dataset = await datasets.fetchOne(1) // gecacht; parallele Aufrufe teilen sich einen Request
const regions = await datasets.fetchColumnValues(1, 'region', '', { limit: 50 })
```

Siehe [Stores](../06-stores.md#usedatasetstore).
