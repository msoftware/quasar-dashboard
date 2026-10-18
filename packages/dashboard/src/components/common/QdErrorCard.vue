<template>
  <div
    class="qd-error-card column items-center justify-center text-center q-pa-md"
    role="alert"
    :data-testid="testid"
  >
    <q-icon name="error_outline" size="32px" color="negative" aria-hidden="true" />
    <div class="text-subtitle2 q-mt-sm">{{ title ?? t('qd.errors.chartError') }}</div>
    <div class="qd-error-card__message text-body2 q-mt-xs">{{ message }}</div>
    <q-btn
      v-if="retryable"
      class="q-mt-sm"
      outline
      color="primary"
      no-caps
      icon="refresh"
      :label="t('qd.common.retry')"
      data-testid="qd-retry"
      @click="emit('retry')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ApiError } from '../../api'
import { errorMessage } from './error-message'

const props = withDefaults(
  defineProps<{
    error: ApiError | Error | null
    title?: string
    retryable?: boolean
    testid?: string
  }>(),
  { retryable: true, testid: 'qd-chart-error' },
)
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
const message = computed(() => errorMessage(props.error, t))
</script>

<style lang="scss">
.qd-error-card {
  height: 100%;
  min-height: 120px;
  &__message {
    opacity: 0.8;
    max-width: 480px;
    overflow-wrap: anywhere;
  }
}
</style>
