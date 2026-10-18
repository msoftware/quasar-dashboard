<template>
  <div class="qd-control-panel column no-wrap" data-testid="qd-control-panel">
    <q-tabs
      v-model="tab"
      dense
      no-caps
      align="justify"
      active-color="primary"
      indicator-color="primary"
    >
      <q-tab name="data" :label="t('qd.explore.tabs.data')" data-testid="qd-tab-data" />
      <q-tab
        name="customize"
        :label="t('qd.explore.tabs.customize')"
        data-testid="qd-tab-customize"
      />
    </q-tabs>
    <q-separator />
    <div class="qd-control-panel__body col">
      <template v-for="section in sections" :key="section.titleKey">
        <q-expansion-item
          default-opened
          dense
          header-class="text-weight-medium"
          :label="t(`qd.${section.titleKey}`)"
          :data-testid="`qd-section-${section.titleKey.split('.').pop()}`"
        >
          <div class="column q-gutter-md q-pa-sm">
            <control-renderer
              v-for="control in visible(section.controls)"
              :key="control.name"
              :control="control"
              :params="params"
              :dataset="dataset"
              :errors="errorsByControl[control.name] ?? []"
              @update="(name, value) => emit('update', name, value)"
            />
          </div>
        </q-expansion-item>
        <q-separator />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Dataset } from '../../types/domain'
import type {
  ChartParams,
  ControlConfig,
  ControlTab,
  ValidationError,
  VizPlugin,
} from '../../types/viz'
import ControlRenderer from './controls/ControlRenderer.vue'

const props = defineProps<{
  plugin: VizPlugin
  params: ChartParams
  dataset: Dataset | null
  errorsByControl: Record<string, ValidationError[]>
}>()
const emit = defineEmits<{ update: [string, unknown] }>()
const { t } = useI18n()

const tab = ref<ControlTab>('data')
const sections = computed(() => props.plugin.controlPanel.filter((s) => s.tab === tab.value))

function visible(controls: ControlConfig[]): ControlConfig[] {
  return controls.filter(
    (c) => !c.visibleWhen || c.visibleWhen(props.params, { dataset: props.dataset }),
  )
}
</script>

<style lang="scss">
.qd-control-panel {
  height: 100%;
  min-height: 0;
  &__body {
    overflow-y: auto;
    min-height: 0;
  }
}
</style>
