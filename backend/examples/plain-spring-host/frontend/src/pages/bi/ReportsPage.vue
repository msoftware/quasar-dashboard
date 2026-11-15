<template>
  <q-page padding>
    <h1 class="text-h5 q-mt-none q-mb-xs">{{ t('app.reports.title') }}</h1>
    <p class="text-body2">{{ t('app.reports.intro') }}</p>

    <div v-if="loadFailed" class="text-negative" role="alert" data-testid="app-reports-error">
      {{ t('app.reports.loadFailed') }}
    </div>
    <div v-else-if="loaded && reports.length === 0" data-testid="app-reports-empty">
      {{ t('app.reports.empty') }}
    </div>
    <q-list v-else bordered separator class="app-reports rounded-borders" data-testid="app-reports">
      <q-item
        v-for="report in reports"
        :key="report.id"
        v-ripple
        clickable
        :to="{ name: 'dashboard', params: { idOrSlug: report.slug ?? String(report.id) } }"
        data-testid="app-report-link"
      >
        <q-item-section avatar><q-icon name="dashboard" /></q-item-section>
        <q-item-section>
          <q-item-label data-testid="app-report-title">{{ report.dashboard_title }}</q-item-label>
          <q-item-label v-if="report.description" caption>{{ report.description }}</q-item-label>
        </q-item-section>
      </q-item>
    </q-list>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDashboardApi, type DashboardListItem } from '@jentsch/quasar-dashboard'

/**
 * An own page on top of the typed API of the library: readers get a plain list of the published
 * dashboards. `QdDashboardList` is for editors, it offers creating, editing and deleting.
 */
const { t } = useI18n()
const api = useDashboardApi()

const reports = ref<DashboardListItem[]>([])
const loaded = ref(false)
const loadFailed = ref(false)

onMounted(async () => {
  try {
    const response = await api.dashboards.list({
      filters: [{ col: 'published', opr: 'eq', value: true }],
      order_column: 'dashboard_title',
      order_direction: 'asc',
      page_size: 100,
    })
    reports.value = response.result
  } catch {
    loadFailed.value = true
  } finally {
    loaded.value = true
  }
})
</script>

<style lang="scss">
.app-reports {
  max-width: 640px;
}
</style>
