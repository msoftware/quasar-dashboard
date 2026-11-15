<template>
  <q-page padding>
    <!-- readers see the dashboard, only editors get the edit mode -->
    <qd-dashboard
      :key="idOrSlug"
      :dashboard-id="dashboardId"
      :slug="slug"
      :editable="session.isEditor"
      :edit="session.isEditor && route.query.edit === '1'"
      @open-chart="(id: number) => router.push({ name: 'explore', query: { chart: id } })"
      @edit-change="onEditChange"
    />
  </q-page>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { QdDashboard } from '@jentsch/quasar-dashboard'
import { useSessionStore } from '@/stores/session'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const idOrSlug = computed(() => String(route.params.idOrSlug ?? ''))
const dashboardId = computed(() => (/^\d+$/.test(idOrSlug.value) ? Number(idOrSlug.value) : null))
const slug = computed(() => (dashboardId.value === null ? idOrSlug.value : null))

/** Keeps `?edit=1` in sync with the edit mode (other query params such as native_filters stay). */
function onEditChange(editing: boolean): void {
  const query = { ...route.query }
  if (editing) query.edit = '1'
  else delete query.edit
  void router.replace({ query })
}
</script>
