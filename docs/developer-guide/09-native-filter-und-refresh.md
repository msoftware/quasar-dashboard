# 9. Native Filter und Auto-Refresh

## 9.1 Native Filter

Native Filter sind **dashboard-weite** Filter in der Filterleiste links. Sie gehören zum Dashboard
(`json_metadata.native_filter_configuration`), nicht zu einzelnen Charts.

### Filtertypen

| `filterType`        | Bedienelement                                               | Wirkung auf die Query eines Charts                                             |
| ------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `filter_select`     | `QSelect`; Werte über `/column/values`, mit Suche           | Einfachauswahl `==` bzw. `!=` (invertiert), Mehrfachauswahl `IN` bzw. `NOT IN` |
| `filter_range`      | `QRange` + zwei Zahlenfelder; Grenzen per `MIN`/`MAX`-Query | `>=` und/oder `<=` je gesetzter Grenze                                         |
| `filter_time`       | Zeitbereichs-Picker                                         | überschreibt `time_range`                                                      |
| `filter_timegrain`  | Auswahl der Körnungen                                       | überschreibt `time_grain` (wirkt bei zeitlicher Gruppierung)                   |
| `filter_timecolumn` | Auswahl der zeitlichen Spalten                              | überschreibt `granularity` (Zeitspalte)                                        |

### Datenmodell

```json
{
  "id": "NATIVE_FILTER-region",
  "name": "Region",
  "filterType": "filter_select",
  "description": "Vertriebsregion",
  "targets": [{ "datasetId": 1, "column": { "name": "region" } }],
  "controlValues": {
    "multiSelect": true,
    "enableEmptyFilter": false,
    "defaultToFirstItem": false,
    "sortAscending": true,
    "inverseSelection": false
  },
  "defaultDataMask": { "filterState": { "value": null } },
  "cascadeParentIds": [],
  "scope": { "rootPath": ["ROOT_ID"], "excluded": [3] }
}
```

| Feld                                | Bedeutung                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| `targets[0]`                        | Dataset und Spalte, aus denen die Werte stammen (Zeitfilter ohne Spalte)       |
| `controlValues.multiSelect`         | Mehrfachauswahl                                                                |
| `controlValues.enableEmptyFilter`   | **Pflichtfilter**: Charts im Scope laden erst, wenn ein Wert gesetzt ist       |
| `controlValues.defaultToFirstItem`  | ohne Standardwert den ersten verfügbaren Wert vorauswählen                     |
| `controlValues.inverseSelection`    | `!=`/`NOT IN` statt `==`/`IN`                                                  |
| `defaultDataMask.filterState.value` | Standardwert (Select: Wert oder Liste, Range: `[min, max]`, Zeit: Ausdruck)    |
| `cascadeParentIds`                  | Elternfilter: deren Werte schränken die Werteliste dieses Filters ein          |
| `scope.excluded`                    | IDs der Charts, auf die der Filter **nicht** wirkt (neue Charts sind im Scope) |

### Konfiguration (Bearbeitungsmodus)

„Filter verwalten“ öffnet `FilterConfigDialog`: links die Liste, rechts das Formular.

- **Allgemein:** Name, Typ, Dataset, Spalte (nicht bei Zeitfiltern), Pflichtfilter, Beschreibung.
- **Werte-Filter:** Mehrfachauswahl, „Ersten Wert als Default“, Sortierung, invertierte Auswahl,
  Elternfilter.
- **Scope:** Checkbox-Liste aller Charts des Dashboards.

„Speichern“ schreibt die Konfiguration **sofort** per `PUT /dashboard/{id}/filters` – unabhängig vom
Speichern des Layouts.

### Anwenden

Änderungen in der Filterleiste werden **gesammelt** (`filterDraft`) und erst mit „Filter anwenden“
übernommen (`filterApplied`). Ein Hinweis zeigt offene Änderungen (`qd-filter-pending`).
„Alle zurücksetzen“ stellt die Standardwerte wieder her und wendet sie an.

Nach dem Anwenden lädt das Dashboard nur Charts neu, deren effektive Filter sich geändert haben und die
sichtbar sind. Unsichtbare Charts laden beim nächsten Sichtbarwerden mit den neuen Werten.

### Wirkung auf Charts

Für jeden Chart berechnet `buildChartFilterState()` (`utils/native-filters.ts`), welche Filter wirken.
Ein Filter wirkt nur, wenn **alle** Bedingungen erfüllt sind:

1. Der Chart liegt im **Scope** (nicht in `excluded`).
2. **Dataset-Abgleich:**
   - Werte-/Range-Filter: Das Dataset des Charts ist das Ziel-Dataset **oder** hat eine Spalte mit
     gleichem Namen. Die Spalte muss im Dataset des Charts existieren.
   - Zeitfilter: Das Dataset ist das Ziel-Dataset **oder** hat eine zeitliche Spalte.
3. Der Filter hat einen Wert. Hat er keinen und ist er Pflicht, wird der Chart **blockiert**
   (`missingRequired`).
4. **Time Grain** nur bei Charts mit Zeitachse: `usesTimeGrain(plugin, params, dataset)`
   (`viz/shared/query.ts`) baut die Queries probeweise mit einem Raster und prüft, ob eine Query nach
   einer zeitlichen Spalte gruppiert. Nur dann wendet das Backend ein Raster an (beide Backends
   bündeln die erste zeitliche Spalte in `columns`). Sonst bleibt die Query unverändert.

Nicht anwendbare Filter mit Wert landen in `rejected` mit Grund (`dataset_mismatch`,
`no_temporal_column`, `no_time_axis`). Der **Filter-Indikator** am Chart zeigt die Anzahl angewendeter Filter; sein
Tooltip listet angewendete und abgelehnte Filter.

Ergebnis ist ein `ExtraFormData`, das `plugin.buildQuery(params, extra)` erhält:

```ts
{
  filters: [{ col: 'region', op: 'IN', val: ['EMEA', 'APAC'], isExtra: true }],
  time_range: 'Last quarter',
  time_grain: 'P1M',
  granularity: 'order_date',
}
```

### Abhängige Filter (Kaskaden)

Hat ein Filter Elternfilter, enthält die Werte-Query des Kindes deren aktuelle Auswahl als `filters`
(`cascadeFilters()`). Beispiel: Region = AMER → Land bietet nur „Canada“ und „United States“ an. Das
Backend muss dafür den optionalen Parameter `filters` von
`GET /dataset/{id}/column/{col}/values` unterstützen (siehe [Backend](11-backend-anbindung.md)).

Als Elternfilter bietet der Dialog nur Auswahlfilter an, deren Spalte im Dataset des Kindfilters
existiert (`canCascadeFrom()`); das Backend lehnt unbekannte Filterspalten in der Werte-Abfrage mit
422 ab. Beim Speichern entfallen Elternfilter, die diese Bedingung nicht mehr erfüllen, etwa nach
einem Wechsel des Datasets. Ältere Konfigurationen mit solchen Elternfiltern überspringt
`cascadeFilters()`, sobald das Dataset des Kindfilters geladen ist.

### URL-Zustand

Mit vue-router und `syncUrl` (Standard) stehen die angewendeten Werte als JSON in
`?native_filters=…`, z. B. `?native_filters={"NATIVE_FILTER-region":["EMEA"]}`. Beim Laden haben diese
Werte Vorrang vor den Standardwerten. Teilen per Link funktioniert damit ohne weitere Logik.

### Filter in eigenen Seiten

Ohne `QdDashboard` lässt sich dieselbe Logik mit [`useNativeFilters`](05-composables.md#usenativefilters)
und `QdChartRenderer :extra` nutzen.

---

## 9.2 Auto-Refresh

| Aspekt            | Verhalten                                                                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auswahl           | Menü in der Kopfzeile: „Nicht aktualisieren“, die Intervalle aus `refreshIntervals` (Standard 10 s … 24 h), „Benutzerdefiniert“ (Sekunden, min. 10)       |
| Gültigkeit        | Die Auswahl gilt **nur für die Sitzung**. Der Dashboard-Standard steht in `json_metadata.refresh_frequency` und wird im Eigenschaften-Dialog gespeichert. |
| Taktung           | `useAutoRefresh` mit `setTimeout`-Kette: Der nächste Lauf startet erst, wenn alle Requests des vorigen fertig sind.                                       |
| Unsichtbarer Tab  | pausiert; beim Sichtbarwerden sofort, falls überfällig                                                                                                    |
| Requests          | `force: true` (Cache umgehen)                                                                                                                             |
| Ausnahmen         | Charts in `json_metadata.timed_refresh_immune_slices` werden übersprungen                                                                                 |
| Bearbeitungsmodus | Auto-Refresh ist pausiert                                                                                                                                 |
| Anzeige           | dezent „Zuletzt aktualisiert: hh:mm:ss“ (`qd-last-refreshed`), keine Toasts                                                                               |
| Manuell           | „Jetzt aktualisieren“ lädt alle sichtbaren Charts mit `force: true` und startet den Timer neu                                                             |

Eine konfigurierte Liste **ersetzt** die Standard-Intervalle vollständig:

```ts
createQuasarDashboard({ baseUrl, refreshIntervals: [60, 300, 900, 3600] })
```

---

## 9.3 CSV-Export aus Dashboards

Das Item-Menü „CSV exportieren“ verwendet den **aktuellen** Query-Kontext des Charts, also inklusive
angewendeter nativer Filter und Dashboard-Farbschema. Exportiert wird die Query `csvQueryIndex` des
Plugins (Big Number und Pivot: die Detaildaten). Datei: `<slug>_<YYYYMMDD-HHmmss>.csv` mit UTF-8-BOM.
