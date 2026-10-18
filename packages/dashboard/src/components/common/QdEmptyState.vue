<template>
  <div
    class="qd-empty-state column items-center justify-center text-center q-pa-lg"
    :data-testid="testid"
  >
    <div class="qd-empty-state__illustration flex flex-center q-mb-md" aria-hidden="true">
      <q-icon :name="icon" size="40px" />
    </div>
    <div class="text-subtitle1 text-weight-medium">{{ title }}</div>
    <div v-if="hint" class="qd-empty-state__hint text-body2 q-mt-xs">{{ hint }}</div>
    <q-btn
      v-if="actionLabel"
      class="q-mt-md"
      color="primary"
      unelevated
      no-caps
      :icon="actionIcon"
      :label="actionLabel"
      :data-testid="`${testid}-action`"
      @click="emit('action')"
    />
    <slot />
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    hint?: string | undefined
    icon?: string
    actionLabel?: string | undefined
    actionIcon?: string
    testid?: string
  }>(),
  { icon: 'inbox', actionIcon: 'add', testid: 'qd-empty-state' },
)
const emit = defineEmits<{ action: [] }>()
</script>

<style lang="scss">
.qd-empty-state {
  min-height: 160px;
  height: 100%;
  &__illustration {
    width: 72px;
    height: 72px;
    border-radius: 50%;
    color: var(--q-primary);
    background: color-mix(in srgb, var(--q-primary) 12%, transparent);
  }
  &__hint {
    opacity: 0.75;
    max-width: 420px;
  }
}
</style>
