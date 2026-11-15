<template>
  <div class="fullscreen text-center q-pa-md flex flex-center" data-testid="app-not-found">
    <div>
      <div class="text-h2">404</div>
      <div class="text-h6 q-my-md">{{ t('app.notFound') }}</div>
      <q-btn unelevated no-caps color="primary" to="/" :label="t('app.goHome')" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>
