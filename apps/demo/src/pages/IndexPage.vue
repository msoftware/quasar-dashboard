<template>
  <q-page padding>
    <h1 class="text-h4 q-mt-none q-mb-sm">{{ t('app.title') }}</h1>
    <p class="text-body1 q-mb-lg">{{ t('app.home.intro') }}</p>
    <div class="row q-col-gutter-md">
      <div v-for="tile in tiles" :key="tile.name" class="col-12 col-sm-6 col-md-4">
        <q-card flat bordered class="full-height">
          <q-item
            clickable
            :to="{ name: tile.name }"
            class="full-height q-pa-md"
            :data-testid="`demo-tile-${tile.name}`"
          >
            <q-item-section avatar
              ><q-icon :name="tile.icon" color="primary" size="32px"
            /></q-item-section>
            <q-item-section>
              <q-item-label class="text-h6">{{ t(`app.nav.${tile.name}`) }}</q-item-label>
              <q-item-label caption>{{ t(`app.home.${tile.name}`) }}</q-item-label>
            </q-item-section>
          </q-item>
        </q-card>
      </div>
    </div>
    <q-btn
      v-if="canReset"
      class="q-mt-lg"
      outline
      color="primary"
      icon="restart_alt"
      no-caps
      :label="t('app.home.resetMock')"
      data-testid="demo-reset-mock"
      @click="reset"
    />
  </q-page>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { MOCK_API } from '@/mock-mode'
import { useQuasar } from 'quasar'

const { t } = useI18n()
const $q = useQuasar()
const canReset = computed(() => MOCK_API)
const tiles = [
  { name: 'datasets', icon: 'table_view' },
  { name: 'charts', icon: 'insert_chart' },
  { name: 'explore', icon: 'query_stats' },
  { name: 'dashboards', icon: 'dashboard' },
  { name: 'playground', icon: 'science' },
] as const

function reset(): void {
  window.__qdMock?.reset()
  $q.notify({ type: 'positive', message: t('app.home.resetDone') })
  setTimeout(() => window.location.reload(), 300)
}
</script>
