<template>
  <q-dialog
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @before-show="init"
  >
    <q-card class="qd-save-chart" data-testid="qd-save-dialog">
      <q-card-section class="text-h6">{{ t('qd.explore.save.title') }}</q-card-section>
      <q-card-section class="column q-gutter-md q-pt-none">
        <q-input
          v-model="name"
          outlined
          dense
          autofocus
          maxlength="250"
          :label="`${t('qd.explore.save.name')} *`"
          :rules="[(v: string) => !!v?.trim() || t('qd.validation.required')]"
          data-testid="qd-save-name"
        />
        <q-input
          v-model="description"
          outlined
          dense
          autogrow
          :label="t('qd.explore.save.description')"
          data-testid="qd-save-description"
        />
        <div>
          <div class="text-caption q-mb-xs">{{ t('qd.explore.save.addToDashboard') }}</div>
          <q-option-group
            v-model="target"
            dense
            inline
            :options="[
              { value: 'none', label: t('qd.explore.save.noDashboard') },
              { value: 'existing', label: t('qd.explore.save.existingDashboard') },
              { value: 'new', label: t('qd.explore.save.newDashboard') },
            ]"
            data-testid="qd-save-target"
          />
        </div>
        <q-select
          v-if="target === 'existing'"
          v-model="dashboardId"
          outlined
          dense
          emit-value
          map-options
          options-dense
          :options="dashboardOptions"
          :label="t('qd.common.dashboard')"
          data-testid="qd-save-dashboard"
        />
        <q-input
          v-if="target === 'new'"
          v-model="newTitle"
          outlined
          dense
          :label="t('qd.explore.save.newDashboardTitle')"
          data-testid="qd-save-new-dashboard"
        />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn v-close-popup flat no-caps :label="t('qd.common.cancel')" />
        <q-btn
          v-if="canOverwrite"
          outline
          no-caps
          color="primary"
          :label="t('qd.explore.save.saveAsNew')"
          :disable="!valid"
          :loading="saving"
          data-testid="qd-save-as-new"
          @click="submit(true)"
        />
        <q-btn
          unelevated
          no-caps
          color="primary"
          :label="canOverwrite ? t('qd.explore.save.overwrite') : t('qd.common.save')"
          :disable="!valid"
          :loading="saving"
          data-testid="qd-save-confirm"
          @click="submit(!canOverwrite)"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDashboardStore } from '../../stores/dashboards'
import type { Id } from '../../types/domain'

export interface SaveChartRequest {
  asNew: boolean
  sliceName: string
  description: string | null
  dashboardId: Id | null
  newDashboardTitle: string | null
}

const props = defineProps<{
  modelValue: boolean
  initialName: string
  initialDescription?: string | null
  canOverwrite: boolean
  saving?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [boolean]; save: [SaveChartRequest] }>()
const { t } = useI18n()
const dashboards = useDashboardStore()

const name = ref('')
const description = ref('')
const target = ref<'none' | 'existing' | 'new'>('none')
const dashboardId = ref<Id | null>(null)
const newTitle = ref('')

const dashboardOptions = computed(() =>
  dashboards.list.map((d) => ({ value: d.id, label: d.dashboard_title })),
)
const valid = computed(
  () =>
    name.value.trim().length > 0 &&
    (target.value !== 'existing' || dashboardId.value !== null) &&
    (target.value !== 'new' || newTitle.value.trim().length > 0),
)

function init(): void {
  name.value = props.initialName
  description.value = props.initialDescription ?? ''
  target.value = 'none'
  dashboardId.value = null
  newTitle.value = ''
  void dashboards
    .fetchList({ order_column: 'dashboard_title', order_direction: 'asc', page_size: 100 })
    .catch(() => undefined)
}

function submit(asNew: boolean): void {
  if (!valid.value) return
  emit('save', {
    asNew,
    sliceName: name.value.trim(),
    description: description.value.trim() || null,
    dashboardId: target.value === 'existing' ? dashboardId.value : null,
    newDashboardTitle: target.value === 'new' ? newTitle.value.trim() : null,
  })
}
</script>

<style lang="scss">
.qd-save-chart {
  width: 480px;
  max-width: 95vw;
}
</style>
