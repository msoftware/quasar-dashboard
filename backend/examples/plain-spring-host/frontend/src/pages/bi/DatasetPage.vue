<template>
  <q-page padding>
    <q-btn
      flat
      no-caps
      icon="arrow_back"
      class="q-mb-sm"
      :label="t('app.nav.datasets')"
      :to="{ name: 'datasets' }"
    />
    <qd-dataset-preview
      :dataset-id="datasetId"
      @create-chart="(id: number) => router.push({ name: 'explore', query: { dataset: id } })"
    />
  </q-page>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { QdDatasetPreview } from '@jentsch/quasar-dashboard'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const datasetId = computed(() => Number(route.params.id))
</script>
