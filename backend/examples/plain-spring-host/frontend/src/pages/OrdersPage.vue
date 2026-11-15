<template>
  <q-page padding>
    <h1 class="text-h5 q-mt-none q-mb-md">{{ t('app.orders.title') }}</h1>

    <!-- what the page showed before: data of the app's own API -->
    <q-card flat bordered class="q-mb-md app-orders__count">
      <q-card-section>
        <div class="text-caption">{{ t('app.orders.orderLines') }}</div>
        <div v-if="loadFailed" class="text-negative" role="alert" data-testid="app-orders-error">
          {{ t('app.orders.loadFailed') }}
        </div>
        <div v-else class="text-h4" data-testid="app-orders-count">{{ orderLines ?? '…' }}</div>
      </q-card-section>
    </q-card>

    <!-- new: charts of the dashboard library inside an existing page (users with a BI role only) -->
    <div v-if="session.isViewer" class="row q-col-gutter-md" data-testid="app-orders-charts">
      <div class="col-12 col-md-4">
        <q-card flat bordered>
          <q-card-section class="app-orders__chart" data-testid="app-orders-revenue-total">
            <qd-chart-renderer
              :params="revenueTotal"
              :title="t('app.orders.revenueTotal')"
              show-title
            />
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-md-8">
        <q-card flat bordered>
          <q-card-section class="app-orders__chart" data-testid="app-orders-revenue-by-region">
            <qd-chart-renderer
              :params="revenueByRegion"
              :title="t('app.orders.revenueByRegion')"
              show-title
            />
          </q-card-section>
        </q-card>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { QdChartRenderer, getVizPlugin, type ChartParams } from '@jentsch/quasar-dashboard'
import { fetchOrderLineCount } from '@/api/app-fetch'
import { useSessionStore } from '@/stores/session'

const { t } = useI18n()
const session = useSessionStore()

const orderLines = ref<number | null>(null)
const loadFailed = ref(false)

/** The dataset `order_facts` of the backend (`BiCatalog.ORDER_FACTS`). */
const ORDER_FACTS = '1__table'

/** Parameters of a chart without a saved chart: the defaults of its type plus what it shows. */
function chart(type: string, params: Record<string, unknown>): ChartParams | null {
  const plugin = getVizPlugin(type)
  return plugin
    ? { ...plugin.defaults(), viz_type: type, datasource: ORDER_FACTS, ...params }
    : null
}

const revenueTotal = chart('big_number', {
  metric: 'revenue',
  show_trend: false,
  number_format: ',.2f',
})
const revenueByRegion = chart('bar', { x_axis: 'region', metrics: ['revenue'] })

onMounted(async () => {
  try {
    orderLines.value = await fetchOrderLineCount()
  } catch {
    loadFailed.value = true
  }
})
</script>

<style lang="scss">
.app-orders__count {
  max-width: 260px;
}
// the renderer fills its container, so the container needs a height
.app-orders__chart {
  height: 300px;
}
</style>
