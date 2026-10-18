<template>
  <div
    class="qd-list-skeleton"
    data-testid="qd-loading"
    :aria-label="t('qd.a11y.loading')"
    role="status"
  >
    <div v-for="n in rows" :key="n" class="row items-center q-gutter-sm q-py-sm">
      <q-skeleton type="QAvatar" size="28px" />
      <q-skeleton type="text" class="col" />
      <q-skeleton type="text" width="20%" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

withDefaults(defineProps<{ rows?: number }>(), { rows: 5 })
const { t } = useI18n()
</script>
