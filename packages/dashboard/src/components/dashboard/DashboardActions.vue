<template>
  <div class="qd-dashboard-actions row no-wrap items-center">
    <q-btn
      flat
      round
      dense
      icon="open_in_browser"
      :aria-label="t('qd.common.open')"
      data-testid="qd-dashboard-open"
      @click="emit('open')"
    >
      <q-tooltip>{{ t('qd.common.open') }}</q-tooltip>
    </q-btn>
    <template v-if="!readonly">
      <q-btn
        flat
        round
        dense
        icon="edit"
        :aria-label="t('qd.common.edit')"
        data-testid="qd-dashboard-edit-action"
        @click="emit('edit')"
      >
        <q-tooltip>{{ t('qd.common.edit') }}</q-tooltip>
      </q-btn>
      <q-btn
        flat
        round
        dense
        icon="content_copy"
        :aria-label="t('qd.common.duplicate')"
        data-testid="qd-dashboard-duplicate"
        @click="emit('duplicate')"
      >
        <q-tooltip>{{ t('qd.common.duplicate') }}</q-tooltip>
      </q-btn>
      <q-btn
        flat
        round
        dense
        :icon="dashboard.published ? 'public' : 'public_off'"
        :color="dashboard.published ? 'green-8' : undefined"
        :aria-label="t('qd.dashboard.togglePublished')"
        :aria-pressed="dashboard.published"
        data-testid="qd-dashboard-toggle-published"
        @click="emit('toggle')"
      >
        <q-tooltip>{{ t('qd.dashboard.togglePublished') }}</q-tooltip>
      </q-btn>
      <q-btn
        flat
        round
        dense
        icon="delete"
        color="negative"
        :aria-label="t('qd.common.delete')"
        data-testid="qd-dashboard-delete"
        @click="emit('remove')"
      >
        <q-tooltip>{{ t('qd.common.delete') }}</q-tooltip>
      </q-btn>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { DashboardListItem } from '../../types/domain'

defineProps<{
  dashboard: DashboardListItem
  /** Only "open": no edit, duplicate, publish and delete. */
  readonly?: boolean
}>()
const emit = defineEmits<{ open: []; edit: []; duplicate: []; remove: []; toggle: [] }>()
const { t } = useI18n()
</script>
