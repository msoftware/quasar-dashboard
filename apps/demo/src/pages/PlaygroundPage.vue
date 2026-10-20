<template>
  <q-page padding>
    <div class="row items-center q-mb-md q-gutter-sm">
      <h1 class="text-h5 q-my-none col">{{ t('app.playground.title') }}</h1>
      <q-toggle
        :model-value="$q.dark.isActive"
        :label="t('app.darkMode')"
        data-testid="demo-playground-dark"
        @update:model-value="(v: boolean) => $q.dark.set(v)"
      />
      <q-btn-toggle
        :model-value="locale"
        dense
        unelevated
        no-caps
        toggle-color="primary"
        :options="[
          { label: 'DE', value: 'de' },
          { label: 'EN', value: 'en' },
        ]"
        :aria-label="t('app.language')"
        @update:model-value="setLocale"
      />
    </div>
    <p class="text-body2">{{ t('app.playground.fixture') }}</p>
    <div class="row q-col-gutter-md">
      <div v-for="chart in examples" :key="chart.id" class="col-12 col-md-6 col-xl-4">
        <q-card flat bordered :data-testid="`demo-playground-${chart.viz_type}`">
          <q-card-section class="text-subtitle1 q-pb-none">{{ chart.slice_name }}</q-card-section>
          <q-card-section class="demo-playground__chart">
            <qd-chart-renderer :chart-id="chart.id" />
          </q-card-section>
        </q-card>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { QdChartRenderer, useChartStore, type Chart } from '@jentsch/quasar-dashboard'
import { setLocale } from '@/boot/i18n'

const { t, locale } = useI18n()
const charts = useChartStore()

/** The first saved chart of every viz type (seed data). */
const examples = computed(() => {
  const seen = new Set<string>()
  return [...charts.list]
    .sort((a, b) => a.id - b.id)
    .filter((c: Chart) => (seen.has(c.viz_type) ? false : (seen.add(c.viz_type), true)))
})

onMounted(
  () =>
    void charts.fetchList({ page_size: 100, order_column: 'slice_name', order_direction: 'asc' }),
)
</script>

<style lang="scss">
.demo-playground__chart {
  height: 340px;
}
</style>
