<template>
  <div
    class="qd-viz-gallery"
    role="radiogroup"
    :aria-label="t('qd.explore.chooseViz')"
    data-testid="qd-viz-gallery"
  >
    <button
      v-for="item in items"
      :key="item.type"
      type="button"
      role="radio"
      class="qd-viz-gallery__item"
      :class="{ 'qd-viz-gallery__item--active': item.type === modelValue }"
      :aria-checked="item.type === modelValue"
      :disabled="item.disabled"
      :title="item.description"
      :data-testid="`qd-viz-${item.type}`"
      @click="!item.disabled && emit('update:modelValue', item.type as VizType)"
    >
      <q-icon :name="item.icon" size="24px" />
      <!-- lang enables hyphenation; a zero-width space allows a break after "/" -->
      <span class="qd-viz-gallery__label" :lang="locale">{{ breakable(item.label) }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { VizType } from '../../types/viz'
import { listVizPlugins } from '../../viz/registry'

defineProps<{ modelValue: VizType }>()
const emit = defineEmits<{ 'update:modelValue': [VizType] }>()
const { t, locale } = useI18n()
const breakable = (label: string) => label.replace(/\//g, '/\u200b')

const items = computed(() => [
  ...listVizPlugins().map((p) => ({
    type: p.type as string,
    icon: p.icon,
    label: t(`qd.${p.labelKey}`),
    description: t(`qd.explore.viz.${p.type}.description`),
    disabled: false,
  })),
  // Markdown is a dashboard layout element only (FR-EX-2 / FR-MD-1)
  {
    type: 'markdown',
    icon: 'notes',
    label: t('qd.explore.viz.markdown.name'),
    description: t('qd.explore.viz.markdown.description'),
    disabled: true,
  },
])
</script>

<style lang="scss">
.qd-viz-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));
  gap: 6px;
  &__item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 8px 4px;
    border: 1px solid rgba(127, 127, 127, 0.35);
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    &:hover:not(:disabled),
    &:focus-visible {
      border-color: var(--q-primary);
      outline: none;
    }
    &--active {
      border-color: var(--q-primary);
      background: color-mix(in srgb, var(--q-primary) 12%, transparent);
      color: color-mix(in srgb, var(--q-primary) 75%, #000);
    }
    &:disabled {
      cursor: not-allowed;
      opacity: 0.55;
    }
  }
  &__label {
    max-width: 100%;
    font-size: 12px;
    line-height: 1.2;
    text-align: center;
    // long compound words (e.g. "Linien-/Flächendiagramm") are hyphenated instead of clipped
    hyphens: auto;
    overflow-wrap: break-word;
  }
}
.body--dark .qd-viz-gallery__item--active {
  color: color-mix(in srgb, var(--q-primary) 60%, #fff);
}
</style>
