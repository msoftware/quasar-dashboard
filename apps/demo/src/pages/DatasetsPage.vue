<template>
  <q-page padding>
    <h1 class="text-h5 q-mt-none q-mb-md">{{ t('app.nav.datasets') }}</h1>
    <qd-dataset-browser
      @select="(id: number) => router.push({ name: 'dataset', params: { id } })"
      @create-chart="(id: number) => router.push({ name: 'explore', query: { dataset: id } })"
    />
  </q-page>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { QdDatasetBrowser } from '@jentsch/quasar-dashboard'

const { t } = useI18n()
const router = useRouter()
</script>
