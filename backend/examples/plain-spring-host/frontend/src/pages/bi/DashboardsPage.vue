<template>
  <q-page padding>
    <h1 class="text-h5 q-mt-none q-mb-md">{{ t('app.nav.dashboards') }}</h1>
    <qd-dashboard-list
      @open="(d: DashboardRef) => open(d, false)"
      @edit="(d: DashboardRef) => open(d, true)"
      @created="(d: Dashboard) => open({ id: d.id, slug: d.slug }, true)"
    />
  </q-page>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { QdDashboardList, type Dashboard } from '@jentsch/quasar-dashboard'

interface DashboardRef {
  id: number
  slug: string | null
}

const { t } = useI18n()
const router = useRouter()

function open(d: DashboardRef, edit: boolean): void {
  void router.push({
    name: 'dashboard',
    params: { idOrSlug: d.slug ?? String(d.id) },
    ...(edit && { query: { edit: '1' } }),
  })
}
</script>
