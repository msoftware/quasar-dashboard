<template>
  <q-page padding>
    <h1 class="text-h5 q-mt-none q-mb-md">{{ t('app.nav.charts') }}</h1>
    <qd-chart-list
      @edit="(id: number) => router.push({ name: 'explore', query: { chart: id } })"
      @create="router.push({ name: 'explore' })"
    />
  </q-page>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { QdChartList } from '@jentsch/quasar-dashboard'

const { t } = useI18n()
const router = useRouter()
</script>
