<template>
  <q-page padding class="flex flex-center">
    <div class="text-center" data-testid="app-forbidden">
      <q-icon name="lock" size="56px" color="grey-7" />
      <h1 class="text-h5">{{ t('app.forbidden.title') }}</h1>
      <p>{{ t('app.forbidden.text') }}</p>
      <q-btn flat no-caps color="primary" :to="{ name: 'orders' }" :label="t('app.goHome')" />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>
