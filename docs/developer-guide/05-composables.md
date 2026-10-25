# 5. Composables

Öffentlich exportiert sind `useChartData`, `useAutoRefresh`, `useNativeFilters`, `useCsvExport` und
`useDashboardApi`. Alle funktionieren in `<script setup>` und in jedem anderen Kontext, in dem
`inject` auf App-Ebene möglich ist (Komponenten, Pinia-Setup-Stores).

Gemeinsame Eigenschaften:

- Reaktive Eingaben akzeptieren `MaybeRefOrGetter` (Wert, `ref` oder Getter-Funktion).
- Laufende Requests werden beim Aufräumen des Effekt-Scopes abgebrochen (`onScopeDispose`).

---

## `useDashboardApi`

```ts
function useDashboardApi(): DashboardApi
```

Liefert die typisierte REST-API, die `createQuasarDashboard()` bereitstellt. Ohne installiertes Plugin
wirft sie einen erklärenden Fehler.

```ts
import { useDashboardApi } from '@jentsch/quasar-dashboard'

const api = useDashboardApi()
const { result: dataset } = await api.datasets.get(1)
const { count, result } = await api.charts.list({
  filters: [{ col: 'viz_type', opr: 'eq', value: 'bar' }],
  page: 0,
  page_size: 50,
})
```

Alle Endpunkte: [API-Client](07-api-client.md#endpunkte).

---

## `useChartData`

```ts
function useChartData(
  params: MaybeRefOrGetter<ChartParams | null | undefined>,
  extra?: MaybeRefOrGetter<ExtraFormData | undefined>, // Standard { filters: [] }
  opts?: { auto?: boolean }, // Standard auto: true
): {
  results: ShallowRef<QueryResult[]>
  status: Ref<'idle' | 'loading' | 'success' | 'error'>
  error: ShallowRef<ApiError | null>
  queryContext: ComputedRef<QueryContext | null>
  refresh: (force?: boolean) => Promise<void>
  abort: () => void
}
```

Lädt die Daten einer Chart-Konfiguration:

1. Sucht das Plugin zu `params.viz_type`.
2. Baut mit `plugin.buildQuery(params, extra)` den `QueryContext`.
3. Sendet `POST /chart/data`.

Mit `auto: true` lädt es sofort und erneut, **sobald sich die Queries ändern**. Reine
Darstellungsänderungen (z. B. Farbschema) lösen also keinen Request aus. Ein laufender Request wird
abgebrochen, wenn ein neuer startet oder der Scope endet.

### Beispiel: eigene Kennzahl-Kachel

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { useChartData, type BigNumberParams } from '@jentsch/quasar-dashboard'

const props = defineProps<{ region: string | null }>()

const params = computed(
  () =>
    ({
      viz_type: 'big_number',
      datasource: '1__table',
      metric: 'total_revenue',
      show_trend: false,
      adhoc_filters: [],
      time_range: 'Last quarter',
      granularity_sqla: 'order_date',
      time_grain_sqla: null,
      row_limit: 1,
    }) as Partial<BigNumberParams> as BigNumberParams,
)
// Filter von außen als ExtraFormData – wie bei nativen Dashboard-Filtern
const extra = computed(() => ({
  filters: props.region ? [{ col: 'region', op: '==' as const, val: props.region }] : [],
}))

const { results, status, error, refresh } = useChartData(params, extra)
const value = computed(() => results.value[0]?.data[0]?.total_revenue ?? null)
</script>
```

### Beispiel: manuell auslösen

```ts
const data = useChartData(params, undefined, { auto: false })
await data.refresh() // normal (Cache des Backends erlaubt)
await data.refresh(true) // force: true – Cache umgehen
```

---

## `useAutoRefresh`

```ts
function useAutoRefresh(
  intervalSec: MaybeRefOrGetter<number>, // 0 = aus; reaktiv
  callback: () => unknown, // darf ein Promise liefern
  options?: { document?: VisibilitySource },
): {
  lastRefreshed: Ref<Date | null>
  running: Ref<boolean>
  cycles: Ref<number>
  stop: () => void
  restart: () => void
}
```

Periodische Aktualisierung mit **`setTimeout`-Kette** statt `setInterval`:

- Der nächste Zyklus wird erst geplant, wenn der vorige vollständig fertig ist (alle Requests).
  Langsame Backends werden dadurch nicht überlastet.
- Ist der Tab verborgen (`document.visibilityState === 'hidden'`), läuft nichts. Wird er wieder
  sichtbar und der Termin ist überfällig, läuft sofort ein Zyklus.
- Fehler im Callback werden geschluckt; die Charts zeigen sie selbst an, und die Kette läuft weiter.
- Ändert sich `intervalSec`, wird neu geplant. `restart()` setzt den Timer zurück, z. B. nach einem
  manuellen Refresh.

```ts
import { ref } from 'vue'
import { useAutoRefresh } from '@jentsch/quasar-dashboard'

const interval = ref(60)
const { lastRefreshed, running } = useAutoRefresh(interval, async () => {
  await Promise.all([salesChart.value?.refresh(true), kpiChart.value?.refresh(true)])
})
```

In Tests lässt sich `document` injizieren (`VisibilitySource`), zusammen mit Fake-Timern (siehe
`test/unit/auto-refresh.test.ts`).

---

## `useNativeFilters`

```ts
function useNativeFilters(source: {
  filters: MaybeRefOrGetter<NativeFilter[]>
  values: MaybeRefOrGetter<Record<string, unknown>> // angewendeter Wert je Filter-ID
  charts: MaybeRefOrGetter<Chart[]>
  dataset: (id: Id) => Dataset | null
}): {
  states: ComputedRef<Record<Id, ChartFilterState>>
  extraFor: (chartId: Id) => ExtraFormData
}
```

Berechnet für jeden Chart, welche nativen Filter wirken. Die Regeln (Scope, Dataset-Abgleich,
Pflichtfilter) beschreibt [Native Filter](09-native-filter-und-refresh.md#wirkung-auf-charts).
`QdDashboard` nutzt dieselbe Logik intern. Mit dem Composable baust du eigene Filter-UIs um eigene
Chart-Sammlungen:

```ts
import { useNativeFilters, useDatasetStore } from '@jentsch/quasar-dashboard'

const datasets = useDatasetStore()
const { extraFor, states } = useNativeFilters({
  filters: myFilters, // NativeFilter[]
  values: appliedValues, // { 'NATIVE_FILTER-region': ['EMEA'] }
  charts: myCharts, // Chart[]
  dataset: (id) => datasets.get(id),
})
```

```vue
<qd-chart-renderer v-for="c in myCharts" :key="c.id" :chart-id="c.id" :extra="extraFor(c.id)" />
```

`states[chartId]` enthält zusätzlich `applied`, `rejected` (mit Grund) und `missingRequired`. Damit
lassen sich Indikatoren und Pflichtfilter-Hinweise darstellen. Ein Time-Grain-Filter wirkt nur auf
Charts mit Zeitachse, sonst steht er in `rejected` (`no_time_axis`).

---

## `useCsvExport`

```ts
function useCsvExport(): {
  exporting: Ref<boolean>
  exportCsv: (
    context: QueryContext,
    sliceName: string,
    opts?: { queryIndex?: number; now?: Date },
  ) => Promise<string> // Dateiname
}
```

Exportiert den **übergebenen** Query-Kontext als CSV:

- **Request:** `POST /chart/data` mit `result_format: 'csv'` und `result_type: 'full'`, nur mit der
  Query `queryIndex` (Standard 0).
- **Datei:** Die Bibliothek stellt ein UTF-8-BOM voran (Excel-kompatibel). Der Dateiname lautet
  `<slug(sliceName)>_<YYYYMMDD-HHmmss>.csv`.
- **Download:** über Blob und `URL.createObjectURL`.

```ts
import { useCsvExport, useExploreStore } from '@jentsch/quasar-dashboard'

const { exportCsv, exporting } = useCsvExport()
const explore = useExploreStore()
if (explore.queryContext) await exportCsv(explore.queryContext, explore.sliceName)
```

> **Best Practice:** Exportiere immer den Kontext, den der Nutzer gerade sieht, also inklusive nativer
> Filter. Im Dashboard liefert ihn `store.queryContextFor(itemId)`.
