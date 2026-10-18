<template>
  <div class="fullscreen text-center q-pa-md flex flex-center">
    <div>
      <div class="text-h1">404</div>
      <div class="text-h5 q-mb-lg">{{ t('app.notFound') }}</div>
      <q-btn color="primary" unelevated to="/" no-caps :label="t('app.goHome')" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>
