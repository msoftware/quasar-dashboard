# 6. Stores

Alle Stores sind **Pinia-Setup-Stores** und nutzen die Pinia-Instanz der App. Sie holen sich die API
per `useDashboardApi()` und funktionieren daher nur, wenn das Plugin installiert ist.

| Store                        | Pinia-ID                  | Inhalt                                          |
| ---------------------------- | ------------------------- | ----------------------------------------------- |
| `useDatasetStore`            | `qd-datasets`             | Dataset-Liste, gecachte Details, Spaltenwerte   |
| `useChartStore`              | `qd-charts`               | Chart-Liste, gecachte Details, CRUD             |
| `useDashboardStore`          | `qd-dashboards`           | Dashboard-Liste, Details, CRUD, Veröffentlichen |
| `useExploreStore`            | `qd-explore`              | Zustand des Chart-Builders                      |
| `useDashboardViewStore(key)` | `qd-dashboard-view-<key>` | Zustand **einer** Dashboard-Ansicht (Fabrik)    |

## Gemeinsame Muster

**Listen:** `list`, `count`, `loading`, `error` und `fetchList(q: ListQuery)`. Ein neuer Aufruf bricht
den laufenden ab; der abgebrochene wirft **keinen** Fehler. Andere Fehler landen in `error` **und**
werden geworfen.

**Details:** `byId: Map<Id, T>` als Cache. `fetchOne(id, { force })` lädt nur, wenn nicht gecacht oder
`force`.

**Pessimistisches CRUD:** `create`, `update` und `remove` ändern den lokalen Zustand erst nach
erfolgreicher Server-Antwort. **Einzige Ausnahme** ist `togglePublished`; es arbeitet optimistisch und
rollt bei Fehlern zurück.

```ts
const charts = useChartStore()
try {
  await charts.remove(id)
} catch (e) {
  // Zustand unverändert, Fehler anzeigen
}
```

---

## `useDatasetStore`

| Mitglied                                                                | Typ / Signatur                | Beschreibung                                                             |
| ----------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------ |
| `list`                                                                  | `DatasetListItem[]`           | aktuelle Seite                                                           |
| `count`                                                                 | `number`                      | Gesamtanzahl (vor Paginierung)                                           |
| `loading`, `error`                                                      | `boolean`, `ApiError \| null` | Listenzustand                                                            |
| `byId`                                                                  | `Map<Id, Dataset>`            | Cache mit Spalten und Metriken                                           |
| `fetchList(q?)`                                                         | `Promise<void>`               | Seite laden                                                              |
| `fetchOne(id, { force? })`                                              | `Promise<Dataset>`            | gecacht; **gleichzeitige Aufrufe teilen sich einen Request**             |
| `fetchColumnValues(id, column, search?, { limit?, filters?, signal? })` | `Promise<Value[]>`            | eindeutige Werte (Standard-Limit 100); `filters` schränkt ein (Kaskaden) |
| `get(id)`                                                               | `Dataset \| null`             | synchroner Cache-Zugriff                                                 |

---

## `useChartStore`

| Mitglied                                    | Signatur         | Beschreibung                                       |
| ------------------------------------------- | ---------------- | -------------------------------------------------- |
| `list`, `count`, `loading`, `error`, `byId` | –                | wie oben                                           |
| `fetchList(q?)`                             | `Promise<void>`  |                                                    |
| `fetchOne(id, { force? })`                  | `Promise<Chart>` |                                                    |
| `create(payload: ChartCreate)`              | `Promise<Chart>` | `POST /chart/`                                     |
| `update(id, patch)`                         | `Promise<Chart>` | `PUT /chart/{id}`                                  |
| `remove(id)`                                | `Promise<void>`  | `DELETE`; entfernt den Chart aus `list` und `byId` |
| `duplicate(id, sliceName?)`                 | `Promise<Chart>` | Kopie, Standardname „<Name> (2)“                   |

---

## `useDashboardStore`

| Mitglied                                    | Signatur             | Beschreibung                                                          |
| ------------------------------------------- | -------------------- | --------------------------------------------------------------------- |
| `list`, `count`, `loading`, `error`, `byId` | –                    | wie oben (`list` ohne Layout/Metadaten)                               |
| `fetchList(q?)`                             | `Promise<void>`      |                                                                       |
| `fetchOne(idOrSlug, { force? })`            | `Promise<Dashboard>` | Cache nur für numerische IDs; Slugs werden immer geladen              |
| `create(payload: DashboardCreate)`          | `Promise<Dashboard>` | wird vorn in `list` eingefügt                                         |
| `update(id, patch)`                         | `Promise<Dashboard>` |                                                                       |
| `updateFilters(id, filters, version?)`      | `Promise<Dashboard>` | `PUT /dashboard/{id}/filters`; mit `version` 409 bei fremder Änderung |
| `remove(id)`                                | `Promise<void>`      |                                                                       |
| `duplicate(id, title)`                      | `Promise<Dashboard>` | kopiert Layout und Metadaten, `slug: null`, unveröffentlicht          |
| `togglePublished(id)`                       | `Promise<boolean>`   | **optimistisch**, Rollback bei Fehler; liefert den neuen Wert         |

---

## `useExploreStore`

Zustand des Chart-Builders. `QdChartBuilder` ist eine UI über diesem Store.

### Zustand

| Feld                            | Typ                              | Beschreibung                                                |
| ------------------------------- | -------------------------------- | ----------------------------------------------------------- |
| `chart`                         | `Chart \| null`                  | geladener gespeicherter Chart (oder `null` bei neuem Chart) |
| `datasetId` / `dataset`         | `Id \| null` / `Dataset \| null` | gewähltes Dataset                                           |
| `params`                        | `ChartParams`                    | Formularzustand                                             |
| `sliceName`                     | `string`                         | Name im Kopf des Builders                                   |
| `results`                       | `QueryResult[]`                  | Ergebnisse des letzten Laufs                                |
| `samples`                       | `QueryResult \| null`            | Tab „Samples“                                               |
| `queryText`                     | `string \| null`                 | Tab „Query“ (Pseudo-SQL)                                    |
| `status`, `error`, `durationMs` | –                                | letzter Lauf                                                |
| `lastRunParams`, `savedParams`  | `ChartParams \| null`            | Referenzen für `stale` und `dirty`                          |
| `resetControls`                 | `string[]`                       | beim letzten Dataset-Wechsel zurückgesetzte Controls        |

### Abgeleitete Werte

| Getter                       | Bedeutung                                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `plugin`                     | Plugin des aktuellen Viz-Typs                                                                                        |
| `errors` / `errorsByControl` | Ergebnis von `plugin.validate(params, dataset)`                                                                      |
| `canRun`                     | Plugin und Dataset vorhanden, keine Validierungsfehler                                                               |
| `stale`                      | Daten-Controls seit dem letzten Lauf geändert                                                                        |
| `dirty`                      | Abweichung vom gespeicherten Stand; bei einem neuen Chart vom Stand direkt nach der Dataset-Wahl (oder Name gesetzt) |
| `queryContext`               | `QueryContext` der aktuellen Parameter                                                                               |
| `customizeControls`          | Namen der Anpassen-Controls (lösen keinen Request aus)                                                               |

### Aktionen

| Aktion                                                  | Beschreibung                                                                                                                                                                                          |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `init({ chartId?, datasetId?, vizType? })`              | Builder initialisieren; ergänzt fehlende Parameter mit Plugin-Standards; ersetzt `row_limit` 10000 durch `defaultRowLimit`. Liefert `false`, wenn ein späteres `init`/`changeDataset` es überholt hat |
| `setControl(name, value)`                               | einen Parameter setzen                                                                                                                                                                                |
| `changeVizType(type)`                                   | Typ wechseln, kompatible Parameter übernehmen                                                                                                                                                         |
| `changeDataset(id)`                                     | Dataset wechseln; liefert die zurückgesetzten Controls (leer, wenn überholt). Das erste Dataset eines neuen Charts setzt die Plugin-Standards (mit `defaultRowLimit`) und gilt nicht als Änderung     |
| `run({ force? })`                                       | Query ausführen (bricht laufende ab)                                                                                                                                                                  |
| `fetchSamples()` / `fetchQuery()`                       | Tabs „Samples“ und „Query“ laden                                                                                                                                                                      |
| `save({ asNew, sliceName, description?, dashboards? })` | speichern (PUT) oder neu anlegen (POST), inkl. `query_context`; `dashboards` fügt den Chart unten an                                                                                                  |
| `resetResults()`                                        | Ergebnisse verwerfen                                                                                                                                                                                  |

---

## `useDashboardViewStore`

```ts
function useDashboardViewStore(key: Id | string): DashboardViewStore
```

Fabrik: Für jeden `key` (ID oder Slug) entsteht ein eigener Store `qd-dashboard-view-<key>`. Dadurch
können mehrere Dashboards gleichzeitig angezeigt werden. `QdDashboard` erzeugt den Store und stellt
ihn per `provide` bereit.

> **Lebensdauer:** `QdDashboard` holt den Store mit `retainDashboardViewStore(key)` und gibt ihn beim
> Unmount mit `releaseDashboardViewStore(key)` frei. Nach dem letzten Nutzer (dasselbe Dashboard kann
> zweimal angezeigt werden) bricht `release` laufende Anfragen ab und entfernt den Store samt
> Ergebnissen aus Pinia; der nächste Besuch beginnt leer. Wer den Store selbst mit
> `useDashboardViewStore` hält, sollte ihn nach dem Unmount der Komponente nicht weiterverwenden.
> `load()` setzt unabhängig davon alles zurück: Bearbeitungsmodus, Dashboard und Chart-Zustände.

### Zustand

| Feld                                                                      | Typ                              | Beschreibung                                                                                          |
| ------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `dashboard`                                                               | `Dashboard \| null`              | geladenes Dashboard; wird **zuletzt** gesetzt, wenn Charts, Datasets und Filter-Standards bereit sind |
| `loading`, `loadError`                                                    | –                                | Ladezustand                                                                                           |
| `charts`                                                                  | `Map<Id, Chart>`                 | Charts des Dashboards                                                                                 |
| `chartStates`                                                             | `Record<itemId, ChartItemState>` | Status, Ergebnisse, Fehler und Sichtbarkeit je Item                                                   |
| `filterDraft` / `filterApplied`                                           | `Record<filterId, unknown>`      | gesammelte bzw. angewendete Filterwerte                                                               |
| `refreshInterval`, `lastRefreshed`                                        | `number`, `Date \| null`         | Auto-Refresh (Sitzung)                                                                                |
| `editMode`, `draftPosition`, `draftMetadata`, `draftProperties`, `saving` | –                                | Bearbeitungsmodus                                                                                     |

`ChartItemState.status`: `idle` (noch nicht sichtbar) → `queued` → `loading` → `success` | `error`,
außerdem `blocked` (Pflichtfilter fehlt) und `missing` (Chart gelöscht).

### Abgeleitete Werte

`position` (Entwurf oder gespeichert), `metadata`, `properties`, `nativeFilters`, `items`,
`chartItems`, `dirty`, `canUndo`, `canRedo`, `filtersPending`. `dirty` vergleicht den Entwurf mit dem
gespeicherten Stand, wie ihn das Raster zeigt: Schließt das Raster Lücken eines gespeicherten Layouts,
ist das keine Änderung.

### Helfer

| Funktion                                           | Beschreibung                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------ |
| `itemState(itemId)`                                | Zustand eines Items (wird bei Bedarf angelegt)                                 |
| `chartOf(itemId)` / `datasetOf(chart)`             | Chart und Dataset eines Items                                                  |
| `filterStateOf(itemId)`                            | Wirkung der nativen Filter (`extra`, `applied`, `rejected`, `missingRequired`) |
| `effectiveParams(chart)`                           | Parameter inkl. Dashboard-Farbschema                                           |
| `queryContextFor(itemId, { force?, resultType? })` | aktueller Query-Kontext inkl. Filter (z. B. für CSV)                           |

### Aktionen

| Bereich    | Aktion                                                                | Beschreibung                                                                                                      |
| ---------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Laden      | `load(idOrSlug, { initialFilters? })`                                 | Dashboard und Charts parallel, dann Datasets und „Ersten Wert als Default“; `initialFilters` z. B. aus der URL    |
| Daten      | `requestChart(itemId)`                                                | beim ersten Sichtbarwerden (Lazy Loading)                                                                         |
|            | `refreshChart(itemId, { force? })`                                    | in die Warteschlange (max. 6 parallel)                                                                            |
|            | `refreshAll({ force?, respectImmune?, includeHidden? })`              | alle sichtbaren Charts; `respectImmune` überspringt `timed_refresh_immune_slices`                                 |
|            | `abortAll()` / `dispose()`                                            | alle Requests abbrechen                                                                                           |
| Filter     | `setFilterDraft(id, value)`                                           | Wert sammeln (noch nicht angewendet)                                                                              |
|            | `applyFilters()`                                                      | übernehmen; lädt nur betroffene, sichtbare Charts                                                                 |
|            | `resetFilters()`                                                      | Standardwerte wiederherstellen und anwenden                                                                       |
|            | `saveFilters(filters)`                                                | Konfiguration speichern (sofort per API)                                                                          |
| Bearbeiten | `enterEdit()` / `discardEdit()` / `save()`                            | Entwurf anlegen / verwerfen / speichern (ein `PUT`)                                                               |
|            | `addChart(chartId, at?)` / `addMarkdown(text, at?)`                   | Item hinzufügen (unten oder an Rasterposition; `x` wird so begrenzt, dass das Item ins Raster passt)              |
|            | `removeItem(id)` / `updateItem(id, patch)`                            | entfernen / Titel, Markdown oder Hintergrund ändern                                                               |
|            | `updateLayout(layout, { record? })` / `nudge(id, { dx, dy, dw, dh })` | Geometrie; nur echte Änderungen erzeugen einen Undo-Schritt, `record: false` (Kompaktierung durch das Raster) nie |
|            | `undo()` / `redo()`                                                   | Verlauf (bis 50 Schritte)                                                                                         |
|            | `updateProperties(patch)` / `updateMetadata(patch)`                   | Eigenschaften und Metadaten des Entwurfs                                                                          |

### Beispiel: Dashboard-Daten außerhalb von `QdDashboard` auswerten

```ts
import { useDashboardViewStore } from '@jentsch/quasar-dashboard'

const view = useDashboardViewStore('sales-overview')
await view.load('sales-overview')
view.setFilterDraft('NATIVE_FILTER-region', ['EMEA'])
await view.applyFilters()
await view.refreshAll({ includeHidden: true })
const revenue = view.itemState('chart-1').results[0]?.data
```

> **Best Practice:** Rufe Store-Aktionen innerhalb von `QdDashboard` über den bereitgestellten Store
> auf (`useDashboardView()` in internen Komponenten). Lege für dasselbe Dashboard keinen zweiten
> Store-Nutzer an, der parallel `load()` ruft – beide teilen sich den Zustand.
