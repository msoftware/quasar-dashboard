<template>
  <span
    class="qd-type-icon"
    :class="`qd-type-icon--${kind}`"
    role="img"
    :aria-label="t('qd.a11y.typeIcon', { type: label })"
    :title="label"
  >
    <q-icon v-if="kind === 'temporal'" name="schedule" size="16px" />
    <q-icon v-else-if="kind === 'boolean'" name="toggle_on" size="18px" />
    <template v-else-if="kind === 'numeric'">#</template>
    <template v-else>ABC</template>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { GenericDataType } from '../../types/domain'

const props = defineProps<{ type: GenericDataType }>()
const { t } = useI18n()
const kind = computed(
  () => (['numeric', 'string', 'temporal', 'boolean'] as const)[props.type] ?? 'string',
)
const label = computed(() => t(`qd.dataset.types.${kind.value}`))
</script>

<style lang="scss">
.qd-type-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 20px;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.02em;
  // darkened text keeps the contrast ≥ 4.5:1 on the tinted background
  color: color-mix(in srgb, var(--q-primary) 70%, #000);
  background: color-mix(in srgb, var(--q-primary) 12%, transparent);
  &--temporal {
    color: color-mix(in srgb, var(--q-secondary) 60%, #000);
    background: color-mix(in srgb, var(--q-secondary) 14%, transparent);
  }
  &--boolean {
    color: color-mix(in srgb, var(--q-accent) 70%, #000);
    background: color-mix(in srgb, var(--q-accent) 14%, transparent);
  }
}
// on dark surfaces the text is lightened instead of darkened
.body--dark .qd-type-icon {
  color: color-mix(in srgb, var(--q-primary) 45%, #fff);
  background: color-mix(in srgb, var(--q-primary) 22%, transparent);
  &--temporal {
    color: color-mix(in srgb, var(--q-secondary) 45%, #fff);
    background: color-mix(in srgb, var(--q-secondary) 22%, transparent);
  }
  &--boolean {
    color: color-mix(in srgb, var(--q-accent) 45%, #fff);
    background: color-mix(in srgb, var(--q-accent) 22%, transparent);
  }
}
</style>
