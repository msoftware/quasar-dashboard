<template>
  <div class="qd-refresh-menu row items-center no-wrap q-gutter-xs" data-testid="qd-refresh-menu">
    <q-btn
      flat
      round
      dense
      icon="refresh"
      :loading="refreshing"
      :aria-label="t('qd.refresh.refreshNow')"
      data-testid="qd-refresh-now"
      @click="emit('refresh')"
    >
      <q-tooltip>{{ t('qd.refresh.refreshNow') }}</q-tooltip>
    </q-btn>
    <q-btn
      flat
      dense
      no-caps
      icon="autorenew"
      :color="modelValue > 0 ? 'primary' : undefined"
      :label="modelValue > 0 ? formatInterval(modelValue, t) : undefined"
      :aria-label="
        modelValue > 0
          ? t('qd.refresh.active', { interval: formatInterval(modelValue, t) })
          : t('qd.refresh.menu')
      "
      data-testid="qd-refresh-interval"
    >
      <q-menu
        v-model="open"
        @before-show="custom = modelValue >= MIN_CUSTOM_INTERVAL ? modelValue : 60"
      >
        <q-list dense style="min-width: 220px" role="menu" :aria-label="t('qd.refresh.menu')">
          <q-item-label header>{{ t('qd.refresh.menu') }}</q-item-label>
          <q-item
            v-for="s in [0, ...intervals]"
            :key="s"
            v-close-popup
            clickable
            :active="s === modelValue"
            role="menuitemradio"
            :aria-checked="s === modelValue"
            :data-testid="`qd-refresh-option-${s}`"
            @click="emit('update:modelValue', s)"
          >
            <q-item-section>{{ formatInterval(s, t) }}</q-item-section>
            <q-item-section v-if="s === modelValue" side><q-icon name="check" /></q-item-section>
          </q-item>
          <q-separator />
          <q-item-label header>{{ t('qd.refresh.custom') }}</q-item-label>
          <q-item>
            <q-item-section>
              <q-input
                v-model.number="custom"
                type="number"
                dense
                outlined
                :min="MIN_CUSTOM_INTERVAL"
                :label="t('qd.refresh.customSeconds')"
                :error="custom < MIN_CUSTOM_INTERVAL"
                :error-message="t('qd.validation.minValue', { min: MIN_CUSTOM_INTERVAL })"
                data-testid="qd-refresh-custom"
                @keydown.enter="applyCustom"
              />
            </q-item-section>
            <q-item-section side>
              <q-btn
                flat
                dense
                no-caps
                color="primary"
                :label="t('qd.common.apply')"
                :disable="custom < MIN_CUSTOM_INTERVAL"
                data-testid="qd-refresh-custom-apply"
                @click="applyCustom"
              />
            </q-item-section>
          </q-item>
        </q-list>
      </q-menu>
    </q-btn>
    <span
      v-if="lastRefreshed"
      class="text-caption qd-muted gt-xs"
      data-testid="qd-last-refreshed"
      aria-live="polite"
    >
      {{ t('qd.refresh.lastUpdated', { time: fmt.time(lastRefreshed) }) }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '../../composables/useFormat'
import { formatInterval, MIN_CUSTOM_INTERVAL } from './refresh'

defineProps<{
  modelValue: number
  intervals: number[]
  lastRefreshed: Date | null
  refreshing?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [number]; refresh: [] }>()
const { t } = useI18n()
const fmt = useFormat()
const open = ref(false)
const custom = ref(60)

function applyCustom(): void {
  if (custom.value < MIN_CUSTOM_INTERVAL) return
  emit('update:modelValue', Math.round(custom.value))
  open.value = false
}
</script>
