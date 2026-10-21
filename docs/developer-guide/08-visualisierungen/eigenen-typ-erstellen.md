# Eigenen Visualisierungstyp erstellen

Es gibt zwei Wege:

| Weg                                      | Wann                                                                     | Verfügbare Hilfen                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| **A. Plugin in der eigenen App**         | Ein Projekt braucht einen Spezialtyp; die Bibliothek bleibt unverändert. | nur öffentliche API (`registerVizType`, Typen)                       |
| **B. Eingebauter Typ in der Bibliothek** | Der Typ soll allen Nutzern zur Verfügung stehen.                         | alle internen Helfer (`viz/shared/*`, `useVizContext`, `QdEChart` …) |

Beide Wege nutzen dieselbe Schnittstelle (`VizPlugin`). Das Beispiel ist ein **Tacho (Gauge)**: eine
Metrik, dargestellt zwischen einem Minimum und einem Maximum.

---

## A. Plugin in der eigenen App

### 1. Parametertyp

```ts
// src/viz/gauge/types.ts
import type {
  ChartParams,
  Metric,
  QueryFilter,
  TimeGrain,
  VizType,
} from '@jentsch/quasar-dashboard'

/** `VizType` ist offen: eigene Namen (`^[a-z][a-z0-9_]{0,63}$`) brauchen keinen Cast. */
export const GAUGE: VizType = 'gauge'

export interface GaugeParams extends ChartParams {
  metric: Metric | null
  adhoc_filters: QueryFilter[]
  granularity_sqla: string | null
  time_range: string
  time_grain_sqla: TimeGrain | null
  min_value: number
  max_value: number
  number_format: string
  show_title: boolean
  color_scheme: string
}
```

### 2. Query-Bildung und Validierung (rein)

Die Helfer der Bibliothek (`baseQuery` …) sind intern. Die Logik ist kurz und lässt sich nachbilden.
Wichtig ist, dass `extra` (native Dashboard-Filter) berücksichtigt wird:

```ts
// src/viz/gauge/buildQuery.ts
import type {
  Dataset,
  ExtraFormData,
  QueryObject,
  ValidationError,
} from '@jentsch/quasar-dashboard'
import type { GaugeParams } from './types'

/** Filter des Charts + native Filter; Zeit-Einstellungen des Dashboards haben Vorrang. */
function base(p: GaugeParams, extra: ExtraFormData) {
  return {
    filters: [...p.adhoc_filters, ...extra.filters.map((f) => ({ ...f, isExtra: true }))],
    granularity: extra.granularity ?? p.granularity_sqla,
    time_range: extra.time_range ?? p.time_range ?? 'No filter',
    time_grain: null,
  }
}

export function buildGaugeQuery(p: GaugeParams, extra: ExtraFormData): QueryObject[] {
  return [{ columns: [], metrics: p.metric ? [p.metric] : [], ...base(p, extra), row_limit: 1 }]
}

export function validateGauge(p: GaugeParams, ds: Dataset): ValidationError[] {
  const errors: ValidationError[] = []
  if (!p.metric) errors.push({ control: 'metric', messageKey: 'validation.exactlyOne' })
  else if (typeof p.metric === 'string' && !ds.metrics.some((m) => m.metric_name === p.metric))
    errors.push({
      control: 'metric',
      messageKey: 'validation.metricMissing',
      params: { metric: p.metric },
    })
  if (p.max_value <= p.min_value)
    errors.push({
      control: 'max_value',
      messageKey: 'validation.minValue',
      params: { min: p.min_value },
    })
  return errors
}
```

### 3. Control-Panel und Standardwerte

```ts
// src/viz/gauge/controlPanel.ts
import type { ControlPanelSection } from '@jentsch/quasar-dashboard'
import type { GaugeParams } from './types'

const c = (name: string, type: any, extra = {}) => ({
  name,
  type,
  labelKey: `explore.controls.${name}`,
  ...extra,
})

export const gaugeControlPanel: ControlPanelSection[] = [
  {
    titleKey: 'explore.sections.query',
    tab: 'data',
    controls: [c('metric', 'metric', { required: true })],
  },
  {
    titleKey: 'explore.sections.time',
    tab: 'data',
    controls: [
      c('granularity_sqla', 'granularity', { columnKind: 'temporal', clearable: true }),
      c('time_range', 'time_range'),
    ],
  },
  {
    titleKey: 'explore.sections.filters',
    tab: 'data',
    controls: [c('adhoc_filters', 'adhoc_filters')],
  },
  {
    titleKey: 'explore.sections.chart',
    tab: 'customize', // Skala ändert nur die Darstellung → kein Request
    controls: [
      c('min_value', 'number', { step: 1 }),
      c('max_value', 'number', { step: 1 }),
      c('number_format', 'number_format'),
    ],
  },
]

export function gaugeDefaults(): Omit<GaugeParams, 'datasource' | 'viz_type'> {
  return {
    metric: null,
    adhoc_filters: [],
    granularity_sqla: null,
    time_range: 'No filter',
    time_grain_sqla: null,
    min_value: 0,
    max_value: 100,
    number_format: ',d',
    show_title: true,
    color_scheme: 'qdDefault',
    row_limit: 1,
  }
}
```

> In TypeScript-Projekten mit `noImplicitAny` typisierst du `c()` mit `ControlConfig['type']` statt
> `any`.

### 4. Komponente

```vue
<!-- src/viz/gauge/GaugeChart.vue -->
<template>
  <div class="my-gauge" data-testid="qd-viz-gauge">
    <v-chart :option="option" autoresize :theme="$q.dark.isActive ? 'dark' : undefined" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import VChart from 'vue-echarts'
import type { Dataset, QueryResult } from '@jentsch/quasar-dashboard'
import type { GaugeParams } from './types'

const props = defineProps<{
  params: GaugeParams
  results: QueryResult[]
  width?: number
  height?: number
  dataset?: Dataset | null
}>()
const $q = useQuasar()
const { locale } = useI18n()

/** reine Umrechnung – in eine eigene Datei auslagern und per Unit-Test prüfen */
const option = computed(() => {
  const row = props.results[0]?.data[0] ?? {}
  const label =
    typeof props.params.metric === 'string'
      ? props.params.metric
      : (props.params.metric?.label ?? '')
  const value = typeof row[label] === 'number' ? (row[label] as number) : 0
  const name = props.dataset?.metrics.find((m) => m.metric_name === label)?.verbose_name ?? label
  return {
    animation: true,
    backgroundColor: 'transparent',
    series: [
      {
        type: 'gauge',
        min: props.params.min_value,
        max: props.params.max_value,
        detail: { formatter: (v: number) => new Intl.NumberFormat(locale.value).format(v) },
        data: [{ value, name }],
      },
    ],
  }
})
</script>

<style scoped>
.my-gauge {
  width: 100%;
  height: 100%;
}
</style>
```

### 5. Plugin registrieren

```ts
// src/boot/viz.ts  –  in quasar.config.ts NACH 'dashboard' eintragen
import { defineBoot } from '#q-app'
import { defineAsyncComponent } from 'vue'
import { use } from 'echarts/core'
import { GaugeChart } from 'echarts/charts'
import { registerVizType } from '@jentsch/quasar-dashboard'
import { GAUGE, type GaugeParams } from 'src/viz/gauge/types'
import { buildGaugeQuery, validateGauge } from 'src/viz/gauge/buildQuery'
import { gaugeControlPanel, gaugeDefaults } from 'src/viz/gauge/controlPanel'
import { i18n } from 'src/boot/i18n'

export default defineBoot(() => {
  use([GaugeChart]) // die Bibliothek registriert nur Bar/Line/Pie/Scatter/Heatmap

  registerVizType<GaugeParams>({
    type: GAUGE,
    labelKey: 'explore.viz.gauge.name',
    icon: 'speed',
    controlPanel: gaugeControlPanel,
    defaults: gaugeDefaults,
    validate: validateGauge,
    buildQuery: buildGaugeQuery,
    // muss alle VizComponentProps deklarieren (params, results, width, height, dataset)
    component: defineAsyncComponent(() => import('src/viz/gauge/GaugeChart.vue')),
  })

  // Texte: Schlüssel unter `qd`, DE und EN
  i18n.global.mergeLocaleMessage('de', {
    qd: {
      explore: {
        viz: { gauge: { name: 'Tacho', description: 'Ein Wert auf einer Skala' } },
        controls: { min_value: 'Minimum', max_value: 'Maximum' },
      },
    },
  })
  i18n.global.mergeLocaleMessage('en', {
    qd: {
      explore: {
        viz: { gauge: { name: 'Gauge', description: 'One value on a scale' } },
        controls: { min_value: 'Minimum', max_value: 'Maximum' },
      },
    },
  })
})
```

Der neue Typ erscheint in der Galerie, lässt sich konfigurieren, speichern, in Dashboards einfügen,
filtern und als CSV exportieren – ohne Änderung an der Bibliothek.

### Einschränkungen von Weg A

- **Control-Typen:** Nur die eingebauten `ControlType`s sind verfügbar. Ein neuer Eingabetyp erfordert
  eine Änderung an `ControlRenderer` (Weg B).
- **Backend:** Es muss die verwendeten Metriken/Aggregate kennen; neue Aggregate gibt es nicht.
- **Rasterstandard:** Neue Dashboard-Items bekommen die Standardgröße `6×8`; nur `big_number` hat eine
  eigene (`3×4`).

---

## B. Eingebauter Typ in der Bibliothek

1. **Typ ergänzen:** In `src/types/viz.ts` den Namen zu `BuiltinVizType` und `VIZ_TYPES` hinzufügen
   (`VizType` ist offen und braucht keine Änderung, ADR-024) und `GaugeParams extends CommonParams`
   definieren (in `AnyVizParams` aufnehmen).
2. **Ordner anlegen:** `src/viz/gauge/` nach der [Ordnerkonvention](README.md#ordnerkonvention-eines-typs):
   - `controlPanel.ts` mit `c`, `opt`, `timeSection`, `filtersSection`, `appearanceSection` und
     `commonDefaults`.
   - `buildQuery.ts` mit `baseQuery(p, extra)`, `clean()` und den `validate*`-Helfern.
   - `transformProps.ts` als reine Funktion `(params, results, ctx: TransformContext)` mit
     `baseOption`, `metricDisplayName`, `metricFormat`, `escapeHtml`.
   - `GaugeChart.vue` mit `useVizContext(() => props.dataset)` und `QdEChart`.
3. **ECharts-Modul:** `GaugeChart` in `src/viz/echarts.ts` aufnehmen. Das ist die **einzige** Stelle für
   ECharts-Registrierungen.
4. **Registrieren:** Das Plugin in `BUILTIN_PLUGINS` (`src/viz/builtins.ts`) in Galerie-Reihenfolge
   eintragen.
5. **Texte:** `qd.explore.viz.gauge.{name,description}` und neue `qd.explore.controls.*` in **beiden**
   Sprachdateien (`i18n/en.ts` definiert das Schema; `de.ts` muss es erfüllen, sonst Compile-Fehler).
6. **Optional:** Standardgröße in `utils/grid.ts` (`defaultSize`), `csvQueryIndex` bei mehreren
   Queries.
7. **Tests:**
   - Unit: `buildQuery`-Snapshot für die Standardkonfiguration, `transformProps` aus einer
     Fixture-Antwort (siehe `test/unit/viz-types.test.ts`).
   - Browser: Screenshot hell/dunkel in `test/browser/viz.browser.test.ts`.
   - E2E: den Typ einmal über die UI anlegen (`apps/demo/e2e/charts.spec.ts`).
   - Seed-Konsistenz: Gespeicherte Seed-Charts werden gegen ihr Plugin validiert.
8. **Doku:** [Eingebaute Typen](eingebaute-typen.md) und CHANGELOG ergänzen.

### Vorlage `transformProps` (Weg B)

```ts
import { metricLabel, type QueryResult } from '../../types/query'
import type { GaugeParams } from '../../types/viz'
import { formatNumber } from '../../utils/format'
import {
  baseOption,
  metricDisplayName,
  metricFormat,
  type TransformContext,
} from '../shared/chart-options'

export function transformGaugeProps(
  p: GaugeParams,
  results: QueryResult[],
  ctx: TransformContext,
): Record<string, unknown> {
  const label = p.metric ? metricLabel(p.metric) : ''
  const raw = results[0]?.data[0]?.[label]
  const value = typeof raw === 'number' ? raw : 0
  const spec = metricFormat(label, p.number_format, ctx)
  return {
    ...baseOption(p, ctx),
    series: [
      {
        type: 'gauge',
        min: p.min_value,
        max: p.max_value,
        detail: { formatter: (v: number) => formatNumber(v, spec, ctx.locale) },
        data: [{ value, name: metricDisplayName(label, ctx) }],
      },
    ],
  }
}
```

### Unit-Test-Vorlage

```ts
import { defaultTransformContext } from '../../src/viz/shared/chart-options'
import { buildGaugeQuery } from '../../src/viz/gauge/buildQuery'
import { transformGaugeProps } from '../../src/viz/gauge/transformProps'

it('gauge: one query without grouping, value and format from the saved metric', () => {
  const p = {
    ...gaugeDefaults(),
    viz_type: 'gauge',
    datasource: '1__table',
    metric: 'total_revenue',
  }
  expect(buildGaugeQuery(p, { filters: [] })).toMatchSnapshot()
  const ctx = defaultTransformContext({
    metrics: { total_revenue: { label: 'Total revenue', format: '€,.0f' } },
  })
  const option = transformGaugeProps(p, [fixtureResult({ total_revenue: 42 })], ctx)
  expect(option.series[0].data[0]).toEqual({ value: 42, name: 'Total revenue' })
})
```
