# Chart-Builder: `QdChartBuilder`

Der Chart-Builder („Explore“) erstellt und bearbeitet Charts. Er besteht aus drei Bereichen:

```
┌──────────────────────────────────────────────────────────────────────────┐
│ [Chart-Name                       ]       [CSV exportieren] [Speichern]  │
├───────────────┬────────────────────────────┬─────────────────────────────┤
│ DatasetPanel  │ VizGallery                 │ ExplorePreview              │
│ - Dataset     │ ControlPanel               │ [Chart aktualisieren]       │
│ - Metriken ⇢  │  Tab „Daten“ | „Anpassen“  │ Chart (QdChartRenderer)     │
│ - Spalten  ⇢  │  Abschnitte mit Controls   │ ResultPane: Ergebnis/Query/ │
│  (ziehbar)    │                            │             Samples         │
└───────────────┴────────────────────────────┴─────────────────────────────┘
```

Ab der Breite `md` stehen die Bereiche in zwei verschachtelten `QSplitter`n nebeneinander, darunter als
Tabs (`qd-tab-preview` …).

## Verwendung

```vue
<!-- gespeicherten Chart bearbeiten -->
<qd-chart-builder :chart-id="5" @saved="onSaved" />

<!-- neuer Chart auf einem Dataset, Startvisualisierung Balken -->
<qd-chart-builder :dataset-id="1" viz-type="bar" />

<!-- ganz neu: Dataset wird im Builder gewählt -->
<qd-chart-builder />
```

### Props

| Prop        | Typ               | Standard | Beschreibung                                                                                      |
| ----------- | ----------------- | -------- | ------------------------------------------------------------------------------------------------- |
| `chartId`   | `Id \| null`      | `null`   | Gespeicherten Chart laden. Danach wird die Abfrage automatisch ausgeführt, sofern sie gültig ist. |
| `datasetId` | `Id \| null`      | `null`   | Neuer Chart auf diesem Dataset (wenn kein `chartId`).                                             |
| `vizType`   | `VizType \| null` | `null`   | Start-Visualisierung eines neuen Charts (Standard `table`).                                       |

Ändern sich die Props, initialisiert sich der Builder neu (`useExploreStore().init(...)`).

### Events

| Event           | Payload | Wann                                                           |
| --------------- | ------- | -------------------------------------------------------------- |
| `saved`         | `Chart` | nach erfolgreichem Speichern (PUT) oder „Speichern als“ (POST) |
| `leave-request` | –       | Verlassen mit ungespeicherten Änderungen wurde versucht        |

> **Hinweis:** Es gibt nur **einen** Explore-Store (`qd-explore`). Zwei Builder gleichzeitig auf einer
> Seite teilen sich den Zustand – das ist nicht vorgesehen.

### Slots

| Slot             | Props                                                           | Ort                                          |
| ---------------- | --------------------------------------------------------------- | -------------------------------------------- |
| `header-actions` | `{ chart: Chart \| null; params: ChartParams; dirty: boolean }` | Kopfzeile, vor „CSV exportieren“/„Speichern“ |

`chart` ist bei einem neuen, noch nicht gespeicherten Chart `null`; `dirty` zeigt ungespeicherte
Änderungen. Ein neuer Chart ist erst `dirty`, wenn außer dem Dataset etwas eingestellt oder ein Name
vergeben wurde.

```vue
<qd-chart-builder :chart-id="id">
  <template #header-actions="{ params, dirty }">
    <q-btn flat icon="bookmark_add" label="Als Vorlage" :disable="dirty" @click="saveTemplate(params)" />
  </template>
</qd-chart-builder>
```

## Ablauf

1. **Initialisierung:** `init({ chartId | datasetId, vizType })` lädt Chart und Dataset, ergänzt
   fehlende Parameter mit Standardwerten des Plugins und merkt sich den gespeicherten Zustand für die
   Dirty-Erkennung.
2. **Bearbeiten:** Controls rufen `store.setControl(name, value)` auf. `plugin.validate()` läuft
   reaktiv. Fehler stehen am Control (`errorsByControl`) und sperren „Ausführen“ (`canRun`).
3. **Ausführen:** Ein Klick auf „Chart aktualisieren“ oder **Strg+Enter** (auch in Eingabefeldern,
   Capture-Phase) ruft `store.run()` auf. `buildQueryContext` → `POST /chart/data`; ein laufender
   Request wird abgebrochen.
4. **Veraltet-Markierung:** Weichen die Daten-Controls vom letzten Lauf ab, ist `stale` wahr. Die
   Vorschau wird abgeblendet und der Button gelb. Anpassen-Controls ändern nichts an `stale`.
5. **Speichern:** Der Dialog fragt Name (Pflicht, 1–250 Zeichen), Beschreibung und optional ein
   Dashboard ab (bestehendes oder neues; der Chart wird unten mit Standardgröße angefügt). „Speichern“
   überschreibt (PUT), „Speichern als“ legt neu an (POST). `query_context` wird mitgespeichert.

## DatasetPanel

- `QSelect` mit serverseitiger Suche über die Datasets (`qd-dataset-select`).
- Ein Wechsel ruft `store.changeDataset(id)` auf. Controls, deren Spalten oder Metriken im neuen
  Dataset fehlen, werden zurückgesetzt. Eine Warnung nennt sie (`adaptParamsToDataset`).
- Metriken und Spalten sind durchsuchbar und **ziehbar**: Spalten auf Spalten- oder Metrik-Controls,
  gespeicherte Metriken auf Metrik-Controls.
- **Tastatur-Alternative:** Jeder Eintrag ist ein Button (`qd-panel-metric`, `qd-panel-column`) mit
  einem Menü „Zu „…“ hinzufügen“ (`qd-panel-add`). Es listet die sichtbaren Daten-Controls, zu denen
  der Eintrag passt (`panelTargets`), und emittiert `add(control, entry)`; der Builder übernimmt den
  Eintrag mit denselben Regeln wie beim Ablegen (`withPanelEntry`, `viz/shared/params.ts`).

Drag-&-Drop-Format (`components/explore/controls/dnd.ts`):

| MIME-Typ                  | Inhalt        | Ziel                                                                                      |
| ------------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| `application/x-qd-column` | `column_name` | `ColumnSelectControl`, `MetricControl` (wird zu `SUM` bei Zahlen, sonst `COUNT_DISTINCT`) |
| `application/x-qd-metric` | `metric_name` | `MetricControl`                                                                           |

## VizGallery

Zeigt alle registrierten Plugins (`listVizPlugins()`) und zusätzlich „Markdown“. Markdown ist
deaktiviert, weil es nur als Dashboard-Element existiert. Ein Wechsel ruft
`store.changeVizType(type)` auf:

- **Übernommen werden** Metriken, Dimensionen, Filter, Zeit- und Darstellungsoptionen, sofern der
  bisherige Typ sie anbietet (`transferParams`).
  - Mehrfach-Metriken → Einzel-Metrik: Die erste Metrik wird übernommen.
  - Spalten werden nach passender Art verteilt (gruppierbar, zeitlich, numerisch).
- **Alles andere** bekommt die Standardwerte des Ziel-Typs.

## ControlPanel und ControlRenderer

`ControlPanel` rendert `plugin.controlPanel` in den Tabs **Daten** und **Anpassen** als
aufklappbare Abschnitte (`qd-section-<name>`). Für jedes Control wählt `ControlRenderer` anhand von
`control.type` die passende Eingabe:

| `type`                          | Komponente / Element                          | Wert in `params`                          |
| ------------------------------- | --------------------------------------------- | ----------------------------------------- |
| `metrics` / `metric`            | `MetricControl`                               | `Metric[]` / `Metric \| null`             |
| `columns` / `column`            | `ColumnSelectControl`                         | `string[]` / `string \| null`             |
| `granularity`                   | `ColumnSelectControl` (nur zeitliche Spalten) | `string \| null`                          |
| `adhoc_filters`                 | `AdhocFilterControl`                          | `QueryFilter[]`                           |
| `time_range`                    | `TimeRangeControl`                            | `string` (Zeitbereichs-Ausdruck)          |
| `time_grain`                    | `QSelect` mit `PT1S … P1Y`                    | `TimeGrain \| null`                       |
| `orderby`                       | `OrderByControl`                              | `OrderBy[]`                               |
| `row_limit`, `select`           | `QSelect` mit `control.options`               | Optionswert                               |
| `checkbox`                      | `QToggle`                                     | `boolean`                                 |
| `number`                        | `QInput type=number` (`min`/`max`/`step`)     | `number`                                  |
| `text`                          | `QInput`                                      | `string`                                  |
| `color_scheme`                  | `QSelect` mit Farbvorschau                    | `ColorSchemeId` bzw. `SequentialSchemeId` |
| `number_format` / `date_format` | `FormatSelect`                                | d3-ähnliches Format                       |
| `conditional_formatting`        | `ConditionalFormattingControl`                | `ConditionalFormattingRule[]`             |
| `column_formats`                | `ColumnFormatsControl`                        | `Record<metric, format>`                  |

Jedes Control hat `data-testid="qd-control-<name>"` (Rolle `group`, Name = Label), sein
Eingabeelement `qd-input-<name>`. Hat das Control einen `descriptionKey`, steht der Hilfetext
darunter (`qd-control-description`, per `aria-describedby` verknüpft). Wie man
Controls deklariert, beschreibt [Control-Panel](../08-visualisierungen/control-panel.md).

## Metriken: `MetricControl` und `MetricEditorDialog`

Metriken erscheinen als Chips. Ein Klick auf das Label öffnet den Editor, das × entfernt die Metrik.
**Alt+←/→** verschiebt den fokussierten Chip, alternativ per Ziehen. Der Editor hat zwei Tabs:

- **Einfach (Ad hoc):** Spalte, Aggregat, eigene Bezeichnung.
  - `COUNT(*)` ist ein Eintrag ohne Spalte.
  - Text-, Datums- und boolesche Spalten bieten nur `COUNT` und `COUNT_DISTINCT`.
  - Numerische Spalten bieten zusätzlich `SUM`, `AVG`, `MIN` und `MAX`; vorbelegt ist `SUM`, bei
    Text `COUNT_DISTINCT`.
  - Das automatische Label lautet `AGGREGAT(spalte)`. Eine eigene Bezeichnung setzt
    `hasCustomLabel: true`.
- **Gespeichert:** Auswahl einer Dataset-Metrik. Im Parameter steht dann nur ihr `metric_name`.

Beispiel einer Ad-hoc-Metrik in `params.metrics`:

```json
{
  "expressionType": "SIMPLE",
  "aggregate": "MAX",
  "column": { "column_name": "quantity" },
  "label": "Max Menge",
  "hasCustomLabel": true,
  "optionName": "metric_k3j9x2"
}
```

**Labels müssen je Query eindeutig sein** (sie werden zu Spaltennamen im Ergebnis). Doppelte Labels
erzeugen einen Validierungsfehler am Control und sperren „Ausführen“.

## Filter: `AdhocFilterControl`

Filter sind UND-verknüpft und erscheinen als Chips („region gleich EMEA“). Der Editor
(`FilterEditorDialog`) bietet nur Spalten mit `filterable: true` an und die Operatoren passend zum
Spaltentyp:

| Spaltentyp | Operatoren                                                                |
| ---------- | ------------------------------------------------------------------------- |
| Text       | `==` `!=` `IN` `NOT IN` `LIKE` `ILIKE` `NOT LIKE` `IS NULL` `IS NOT NULL` |
| Zahl       | `==` `!=` `>` `<` `>=` `<=` `IN` `NOT IN` `IS NULL` `IS NOT NULL`         |
| Boolesch   | `IS TRUE` `IS FALSE` `IS NULL`                                            |
| Zeitlich   | `TEMPORAL_RANGE` (Wert ist ein Zeitbereichs-Ausdruck)                     |

Für `IN`/`NOT IN` lädt eine Autovervollständigung Werte über
`GET /dataset/{id}/column/{col}/values`. Die Regeln stehen in `viz/shared/operators.ts`.

## Zeit: `TimeRangeControl`

Picker mit vier Modi und Vorschau des aufgelösten Intervalls (berechnet mit `now()` aus den
Plugin-Optionen):

| Modus             | Ergebnis-Ausdruck                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| Kein Filter       | `No filter`                                                                                             |
| Letzte …          | `Last day` · `Last week` · `Last month` · `Last quarter` · `Last year`                                  |
| Erweitert         | `<since> : <until>`, je Seite ISO-Datum, `today`, `now`, `<n> <unit> ago`, `<n> <unit> later` oder leer |
| Benutzerdefiniert | Datumsauswahl per `QDate`, ergibt `2026-01-01 : 2026-03-31`                                             |

Grammatik und Semantik: [Backend-Anbindung › Zeitbereiche](../11-backend-anbindung.md#zeitbereiche).

Das Control **Time Grain** erscheint nur, wenn die gruppierte Spalte zeitlich ist (`visibleWhen`).

## Vorschau und Ergebnis

`ExplorePreview` enthält den Ausführen-Button (`qd-run`), die Hinweise „noch nicht ausgeführt“
(`qd-not-run`), „veraltet“ (`qd-stale`) und „Einstellungen korrigieren“ (`qd-validation-notice`)
sowie den `QdChartRenderer` im gesteuerten Modus.

`ResultPane` hat drei Tabs:

| Tab      | Inhalt                                                       | Request                  |
| -------- | ------------------------------------------------------------ | ------------------------ |
| Ergebnis | Tabelle der ersten Query (Rohwerte, technische Spaltennamen) | – (aus `store.results`)  |
| Query    | Pseudo-SQL aller Queries                                     | `result_type: 'query'`   |
| Samples  | bis zu 100 Rohzeilen mit den Filtern des Charts              | `result_type: 'samples'` |

Darunter stehen Zeilenanzahl und Abfragezeit (`qd-result-meta`).

## CSV-Export

„CSV exportieren“ exportiert die **aktuelle** Konfiguration, auch ungespeichert:
`POST /chart/data` mit `result_format: 'csv'`. Exportiert wird die Query an Position
`plugin.csvQueryIndex` (Standard 0, also die Detaildaten). Siehe
[`useCsvExport`](../05-composables.md#usecsvexport).

## Zustand programmatisch steuern

Der Builder ist eine dünne UI über `useExploreStore()`. Für eigene Werkzeuge (z. B. Vorlagen) kannst
du den Store direkt nutzen:

```ts
import { useExploreStore } from '@jentsch/quasar-dashboard'

const explore = useExploreStore()
await explore.init({ datasetId: 1, vizType: 'bar' })
explore.setControl('x_axis', 'region')
explore.setControl('metrics', ['total_revenue'])
await explore.run()
const chart = await explore.save({ asNew: true, sliceName: 'Umsatz je Region' })
```

Alle Felder und Aktionen: [Stores › useExploreStore](../06-stores.md#useexplorestore).

## `data-testid` (Auswahl)

`qd-chart-builder`, `qd-chart-name`, `qd-export-csv`, `qd-save`, `qd-dataset-panel`,
`qd-dataset-select`, `qd-panel-metric`, `qd-panel-column`, `qd-viz-gallery`, `qd-viz-<typ>`,
`qd-control-panel`, `qd-tab-data`, `qd-tab-customize`, `qd-control-<name>`, `qd-input-<name>`,
`qd-metric-chip`, `qd-metric-add`, `qd-metric-save`, `qd-filter-chip`, `qd-filter-add`,
`qd-time-range`, `qd-run`, `qd-stale`, `qd-result-pane`, `qd-result-tab-query`, `qd-save-dialog`,
`qd-save-name`, `qd-save-confirm`.
