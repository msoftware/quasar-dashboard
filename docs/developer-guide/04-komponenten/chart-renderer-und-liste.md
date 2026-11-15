# Chart-Renderer und Chart-Liste

## `QdChartRenderer`

Stellt **einen** Chart dar. Die Komponente kümmert sich um Lade-, Fehler- und Leerzustände, misst ihre
Größe (`ResizeObserver`) und rendert die passende Viz-Komponente aus der Registry. Sie arbeitet in drei
Betriebsarten:

| Betriebsart             | Props                                      | Wer lädt Daten?                                |
| ----------------------- | ------------------------------------------ | ---------------------------------------------- |
| **Gespeicherter Chart** | `chartId` (+ `extra`)                      | Renderer: Chart → Dataset → `POST /chart/data` |
| **Parameter**           | `params` (+ `extra`)                       | Renderer: `useChartData(params, extra)`        |
| **Gesteuert**           | `params` + `results` (+ `status`, `error`) | Aufrufer (z. B. Builder, Dashboard)            |

Sobald `results !== null` übergeben wird, lädt der Renderer **nicht** selbst.

### Beispiele

```vue
<!-- 1. gespeicherten Chart einbetten (lädt alles selbst) -->
<div style="height: 360px">
  <qd-chart-renderer :chart-id="7" show-title />
</div>

<!-- 2. mit Filter-Überschreibung, z. B. aus einer eigenen Filterleiste -->
<qd-chart-renderer
  :chart-id="7"
  :extra="{
    filters: [{ col: 'region', op: 'IN', val: selectedRegions }],
    time_range: 'Last quarter',
  }"
/>

<!-- 3. ad hoc aus Parametern, ohne gespeicherten Chart -->
<qd-chart-renderer :params="params" title="Umsatz je Region" show-title />

<!-- 4. gesteuert: Daten kommen von außen -->
<qd-chart-renderer
  :params="params"
  :results="results"
  :status="status"
  :error="error"
  @retry="reload"
/>
```

Parameter für Beispiel 3:

```ts
import type { BarParams } from '@jentsch/quasar-dashboard'

const params = {
  viz_type: 'bar',
  datasource: '1__table', // "<datasetId>__table"
  x_axis: 'region',
  metrics: ['total_revenue'],
  series: null,
  adhoc_filters: [],
  time_range: 'No filter',
  row_limit: 100,
} as Partial<BarParams> as BarParams
```

> **Best Practice:** Fehlende Parameter füllt der Renderer **nicht** mit Standardwerten auf. Für Ad-hoc-
> Charts übernimmst du am besten die Parameter eines im Builder gebauten Charts
> (`chart.params`) und änderst nur die gewünschten Felder.

### Props

| Prop        | Typ                                           | Standard          | Beschreibung                                                                   |
| ----------- | --------------------------------------------- | ----------------- | ------------------------------------------------------------------------------ |
| `chartId`   | `Id \| null`                                  | `null`            | gespeicherten Chart laden und darstellen                                       |
| `params`    | `ChartParams \| null`                         | `null`            | Chart-Parameter (überschreibt die des gespeicherten Charts)                    |
| `results`   | `QueryResult[] \| null`                       | `null`            | Ergebnisse → gesteuerter Modus                                                 |
| `status`    | `'idle' \| 'loading' \| 'success' \| 'error'` | `'idle'`          | Status im gesteuerten Modus                                                    |
| `error`     | `ApiError \| Error \| null`                   | `null`            | Fehler im gesteuerten Modus                                                    |
| `extra`     | `ExtraFormData`                               | `{ filters: [] }` | Filter-/Zeit-Überschreibungen (wie native Filter)                              |
| `title`     | `string \| null`                              | `null`            | Titel; Standard ist `slice_name` des Charts                                    |
| `showTitle` | `boolean \| null`                             | `null`            | Titel über dem Chart; `null` folgt der Chart-Option `show_title` (Standard an) |
| `stale`     | `boolean`                                     | `false`           | als veraltet abblenden (Builder)                                               |
| `dataset`   | `Dataset \| null`                             | `null`            | Dataset (für Metrik-Namen/-Formate); sonst aus dem Store                       |

### Events, Slots, Expose

| Name              | Art    | Beschreibung                                                                                      |
| ----------------- | ------ | ------------------------------------------------------------------------------------------------- |
| `retry`           | Event  | Klick auf „Erneut versuchen“; im selbstladenden Modus lädt der Renderer zusätzlich neu (`force`). |
| `placeholder`     | Slot   | Inhalt, solange weder Daten noch Ladezustand vorliegen                                            |
| `refresh(force?)` | Expose | Daten neu laden (selbstladender Modus)                                                            |

```vue
<qd-chart-renderer ref="chart" :chart-id="7" />
<q-btn label="Neu laden" @click="chart?.refresh(true)" />
```

### Zustände

| Zustand | Bedingung                                | `data-testid`     |
| ------- | ---------------------------------------- | ----------------- |
| Laden   | `status === 'loading'`                   | `qd-loading`      |
| Fehler  | Fehler beim Laden von Chart oder Daten   | `qd-chart-error`  |
| Leer    | erste Query liefert `rowcount === 0`     | `qd-empty-result` |
| Chart   | Plugin gefunden und Ergebnisse vorhanden | `qd-viz-<typ>`    |

### Barrierefreiheit

Der Container hat `role="figure"` und ein `aria-label` „<Typ>: <Name>“. Die ECharts-Canvas tragen
`role="img"` mit Label. In Dashboards bietet „Daten anzeigen“ eine tabellarische Alternative.

### Bereitgestellter Kontext

Der Renderer stellt `QD_VIZ_EXTRA` (die aktuellen `extra`-Überschreibungen) per `provide` bereit. Viz-
Komponenten, die selbst nachladen, können so die Filter des Charts berücksichtigen.

---

## `QdChartList`

Liste aller gespeicherten Charts mit Suche, Filtern und Aktionen.

```vue
<qd-chart-list
  :page-size="25"
  @edit="(id) => router.push({ name: 'explore', query: { chart: id } })"
  @create="router.push({ name: 'explore' })"
  @duplicated="(chart) => $q.notify(chart.slice_name)"
  @deleted="(id) => console.info('gelöscht', id)"
/>
```

### Props und Events

| Name         | Art   | Typ                 | Beschreibung                                             |
| ------------ | ----- | ------------------- | -------------------------------------------------------- |
| `pageSize`   | Prop  | `number` (25)       | Zeilen pro Seite                                         |
| `readonly`   | Prop  | `boolean` (`false`) | Nur-Lese-Modus für Nutzer ohne Schreibrecht, siehe unten |
| `edit`       | Event | `Id`                | Name oder Bearbeiten-Aktion angeklickt                   |
| `create`     | Event | –                   | „Neuer Chart“ bzw. Primäraktion im Leerzustand           |
| `duplicated` | Event | `Chart`             | Kopie wurde angelegt („<Name> (2)“)                      |
| `deleted`    | Event | `Id`                | Chart wurde nach Bestätigung gelöscht                    |

### Slots

| Slot          | Props              | Inhalt                                        |
| ------------- | ------------------ | --------------------------------------------- |
| `row-actions` | `{ chart: Chart }` | eigene Buttons je Zeile, nach den eingebauten |

```vue
<qd-chart-list @edit="openBuilder">
  <template #row-actions="{ chart }">
    <q-btn flat round dense icon="star" aria-label="Favorit" @click="toggleFavorite(chart.id)" />
  </template>
</qd-chart-list>
```

Eigene Viz-Typen (`registerVizType`) erscheinen im Typ-Filter und in der Typspalte mit ihrem
registrierten Namen, unbekannte Typen mit ihrem rohen `viz_type`.

### Verhalten

- **Spalten:** Name (mit Beschreibung), Viz-Typ, Dataset, Anzahl Dashboards, geändert, Aktionen.
- **Suche:** `{ col: 'slice_name', opr: 'ct' }`
- **Filter:** Viz-Typ `{ col: 'viz_type', opr: 'eq' }`, Dataset `{ col: 'datasource_id', opr: 'eq' }`
- **Sortierung:** serverseitig, Standard `changed_on` absteigend.
- **Aktionen:**
  - **Bearbeiten** (Event `edit`)
  - **Duplizieren** – `POST /chart/` mit kopierten Parametern
  - **CSV** – baut den Query-Kontext aus den gespeicherten Parametern (`chart.params`) neu auf;
    exportiert wird die Query `plugin.csvQueryIndex`
  - **Löschen** – Bestätigungsdialog `qd-confirm-ok`/`qd-confirm-cancel`; das Backend entfernt den Chart
    auch aus Dashboards.
- Fehler zeigt die Liste als Banner mit Retry an. Bei leerer Liste erscheint ein Leerzustand mit „Ersten
  Chart erstellen“.
- **Nur-Lese-Modus (`readonly`):** für Nutzer, die Charts nicht ändern dürfen. Es fehlen „Neuer
  Chart“, Bearbeiten, Duplizieren und Löschen, und der Name ist Text statt Link (`qd-chart-name`);
  die Events `edit`, `create`, `duplicated` und `deleted` treten dann nicht auf. Suche, Filter,
  Sortierung, der CSV-Export und der Slot `row-actions` bleiben, etwa für eine eigene Aktion
  „Ansehen“. Die Prop blendet nur Bedienelemente aus: Die Rechte setzt das Backend durch.

### `data-testid`

`qd-chart-list`, `qd-chart-search`, `qd-chart-viz-filter`, `qd-chart-dataset-filter`,
`qd-chart-new`, `qd-chart-table`, `qd-chart-link`, `qd-chart-name` (im Nur-Lese-Modus), `qd-chart-edit`, `qd-chart-duplicate`,
`qd-chart-csv`, `qd-chart-delete`, `qd-list-error`, `qd-empty-state`.
