---
typ: konzept
quellen:
  - docs/developer-guide/09-native-filter-und-refresh.md (9.1)
  - docs/developer-guide/02-architektur.md (2.5)
  - docs/DECISIONS.md (ADR-008, ADR-018)
  - packages/dashboard/src/utils/native-filters.ts
  - packages/dashboard/src/components/filters/FilterConfigDialog.vue
  - packages/dashboard/src/components/filters/NativeFilterControl.vue
  - packages/dashboard/src/viz/shared/query.ts (usesTimeGrain)
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/dashboard/Positions.java
aktualisiert: 2026-10-25
tags: [dashboard, filter]
---

# Native Filter

Dashboard-weite Filter in der Filterleiste (Superset-Begriff). Sie gehören zum Dashboard, nicht zu
einzelnen Charts, und wirken auf alle Charts in ihrem Scope. Ausführlich:
[Entwicklerhandbuch, Kap. 9.1](../../docs/developer-guide/09-native-filter-und-refresh.md).

## Filtertypen

| `filterType`        | Bedienelement                                                   | Wirkung auf die Abfrage eines Charts                                   |
| ------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `filter_select`     | Auswahl mit Suche, Werte über `/column/values`                  | Einfachauswahl `==` (invertiert `!=`), Mehrfachauswahl `IN` (`NOT IN`) |
| `filter_range`      | Schieberegler und Zahlenfelder, Grenzen per `MIN`/`MAX`-Abfrage | `>=` und/oder `<=` je gesetzter Grenze                                 |
| `filter_time`       | Zeitbereichs-Picker                                             | ersetzt `time_range`                                                   |
| `filter_timegrain`  | Auswahl der Zeitraster                                          | ersetzt `time_grain`                                                   |
| `filter_timecolumn` | Auswahl der zeitlichen Spalte                                   | ersetzt `granularity`                                                  |

## Konfiguration

Gespeichert in `json_metadata.native_filter_configuration`:

```json
{
  "id": "NATIVE_FILTER-region",
  "name": "Region",
  "filterType": "filter_select",
  "targets": [{ "datasetId": 1, "column": { "name": "region" } }],
  "controlValues": { "multiSelect": true, "enableEmptyFilter": false, "defaultToFirstItem": false },
  "defaultDataMask": { "filterState": { "value": null } },
  "cascadeParentIds": [],
  "scope": { "rootPath": ["ROOT_ID"], "excluded": [3] }
}
```

- `enableEmptyFilter` macht den Filter zur **Pflicht**: Charts im Scope laden erst, wenn ein Wert
  gesetzt ist.
- `defaultToFirstItem` wählt ohne Standardwert den ersten verfügbaren Wert vor.
- `inverseSelection` kehrt `==`/`IN` in `!=`/`NOT IN` um.
- `scope.excluded` nennt die Charts, auf die der Filter **nicht** wirkt; neue Charts sind im Scope.
- `cascadeParentIds`: Elternfilter, deren Auswahl die Werteliste dieses Filters einschränkt.

Beide Backends prüfen nur die Struktur: `id`, `name`, `filterType` als Text, `targets` als Array,
`scope.excluded` als Array
([Positions.java](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/dashboard/Positions.java)).
Der Dialog „Filter verwalten“ speichert die Konfiguration **sofort** per `PUT /dashboard/{id}/filters`,
unabhängig vom Layout (ADR-018).

## Anwenden

Änderungen in der Filterleiste werden gesammelt (`filterDraft`) und erst mit „Filter anwenden“
übernommen (`filterApplied`). Danach laden nur sichtbare Charts neu, deren wirksame Filter sich
geändert haben; unsichtbare laden beim nächsten Sichtbarwerden. Filter mit „Ersten Wert als
Standard“ werden geladen, bevor das Dashboard erscheint (ADR-018).

## Wirkung auf einen Chart

`buildChartFilterState()` in
[native-filters.ts](../../packages/dashboard/src/utils/native-filters.ts) entscheidet je Chart. Ein
Filter wirkt nur, wenn alle Bedingungen erfüllt sind:

1. Der Chart liegt im **Scope**.
2. **Dataset-Abgleich:** Werte- und Range-Filter brauchen das Ziel-Dataset **oder** eine Spalte
   gleichen Namens im Dataset des Charts; Zeitfilter brauchen das Ziel-Dataset oder irgendeine
   zeitliche Spalte.
3. Der Filter hat einen Wert. Fehlt er bei einem Pflichtfilter, wird der Chart blockiert
   (`missingRequired`).
4. **Time Grain** wirkt nur bei Charts mit Zeitachse. `usesTimeGrain()` baut die Queries probeweise
   mit einem Raster und prüft, ob eine Aggregat-Query nach einer zeitlichen Spalte gruppiert; dieselbe
   Regel wenden beide Backends an (erste zeitliche Spalte in `columns`). Sonst bleibt die Query
   unverändert, der Chart lädt nicht unnötig neu
   ([Testlauf 2026-10, H-43](../analysen/manueller-testlauf-2026-10.md)).

Nicht anwendbare Filter mit Wert landen in `rejected` (`dataset_mismatch`, `no_temporal_column`,
`no_time_axis`) und
erscheinen im Tooltip des Filter-Indikators. Das Ergebnis ist ein `ExtraFormData` für
`plugin.buildQuery(params, extra)`:

```ts
{
  filters: [{ col: 'region', op: 'IN', val: ['EMEA', 'APAC'], isExtra: true }],
  time_range: 'Last quarter',
  time_grain: 'P1M',
  granularity: 'order_date',
}
```

Werte-Filter tragen `isExtra: true`. Fehlt die Spalte im Dataset trotzdem, überspringt das Backend
den Filter und meldet ihn in `rejected_filters` (ADR-008), statt 422 zu antworten.

## Kaskaden

Die Werte-Abfrage eines Kindfilters enthält die aktuelle Auswahl seiner Elternfilter als `filters`
(`cascadeFilters()`), z. B. Region = AMER → Land bietet nur „Canada“ und „United States“. Dafür
unterstützt `GET /dataset/{id}/column/{col}/values` den Parameter `filters`. `NULL` wird nie
geliefert.

Als Elternfilter kommen nur Auswahlfilter in Frage, deren Spalte im Dataset des Kindfilters
existiert (`canCascadeFrom()`). Der Grund: `cascadeFilters()` schickt die Elternauswahl ohne
`isExtra`, und der Werte-Endpunkt lehnt unbekannte Filterspalten mit 422 ab. Der Dialog bietet nur
passende Elternfilter an und entfernt unbrauchbare beim Speichern; ältere Konfigurationen
überspringt `cascadeFilters()`, sobald das Dataset des Kindfilters bekannt ist. Bis Commit `ba98cac`
blieb die Werteliste in diesem Fall stumm leer, siehe
[Bekannte Probleme, P-05](../analysen/bekannte-probleme.md).

## URL und eigene Seiten

- Mit vue-router und `syncUrl` (Standard) stehen die angewendeten Werte in
  `?native_filters={"NATIVE_FILTER-region":["EMEA"]}` und haben beim Laden Vorrang vor den
  Standardwerten. Abschaltbar mit `:sync-url="false"`.
- Ohne `QdDashboard` bietet `useNativeFilters` dieselbe Logik, `QdChartRenderer :extra` nimmt das
  Ergebnis entgegen.

## Siehe auch

- [Auto-Refresh](auto-refresh.md)
- [Dashboard-Layout](dashboard-layout.md)
- [Query-Engine](query-engine.md)
- [Quelle: Kap. 9](../quellen/entwicklerhandbuch-native-filter-und-refresh.md)
