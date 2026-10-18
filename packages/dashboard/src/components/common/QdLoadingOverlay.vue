<template>
  <div
    class="qd-loading-overlay absolute-full"
    data-testid="qd-loading"
    role="status"
    :aria-label="t('qd.a11y.loading')"
  >
    <q-inner-loading showing :label="label" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{ label?: string }>()
const { t } = useI18n()
</script>

<style lang="scss">
.qd-loading-overlay {
  z-index: 2;
}
</style>
