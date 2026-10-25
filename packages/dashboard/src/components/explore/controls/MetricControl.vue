<template>
  <div
    ref="root"
    class="qd-metric-control"
    :class="{ 'qd-drop-active': dropActive }"
    data-testid="qd-metric-control"
    @dragover="onDragOver"
    @dragleave="dropActive = false"
    @drop="onDrop"
  >
    <div class="row items-center q-gutter-xs">
      <q-chip
        v-for="(m, index) in list"
        :key="keyOf(m, index)"
        removable
        dense
        icon="functions"
        color="primary"
        text-color="white"
        draggable="true"
        class="qd-metric-control__chip"
        :title="`${displayName(m)} – ${t('qd.explore.metric.reorder')}`"
        :remove-aria-label="t('qd.common.remove')"
        data-testid="qd-metric-chip"
        @remove="remove(index)"
        @dragstart="onChipDragStart($event, index)"
        @keydown.alt.left.prevent="moveByKey(index, -1)"
        @keydown.alt.right.prevent="moveByKey(index, 1)"
      >
        <!-- edit and remove are sibling controls (a clickable chip would nest the remove button) -->
        <button type="button" class="qd-chip-button ellipsis" @click="edit(index)">
          {{ displayName(m) }}
        </button>
      </q-chip>
      <span v-if="list.length === 0" class="qd-metric-control__empty text-caption">
        {{ t('qd.explore.metric.empty') }}
      </span>
      <q-btn
        v-if="multiple || list.length === 0"
        flat
        dense
        no-caps
        color="primary"
        icon="add"
        :label="t('qd.explore.metric.add')"
        :disable="!dataset"
        data-testid="qd-metric-add"
        @click="add"
      />
    </div>
    <metric-editor-dialog v-model="dialog" :dataset="dataset" :initial="editing" @save="onSave" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Dataset } from '../../../types/domain'
import { metricLabel, type Metric } from '../../../types/query'
import { adhocMetricFor } from '../../../viz/shared/params'
import { DND_COLUMN, DND_METRIC, dragKind } from './dnd'
import MetricEditorDialog from './MetricEditorDialog.vue'

const INTERNAL = 'application/x-qd-metric-index'

const props = withDefaults(
  defineProps<{
    modelValue: Metric[] | Metric | null | undefined
    multiple?: boolean
    dataset: Dataset | null
  }>(),
  { multiple: true },
)
const emit = defineEmits<{ 'update:modelValue': [Metric[] | Metric | null] }>()
const { t } = useI18n()

const dialog = ref(false)
const editing = ref<Metric | null>(null)
const editingIndex = ref<number | null>(null)
const dropActive = ref(false)
const root = ref<HTMLElement | null>(null)

const list = computed<Metric[]>(() =>
  Array.isArray(props.modelValue) ? props.modelValue : props.modelValue ? [props.modelValue] : [],
)

/** Saved metrics show their verbose name; ad-hoc metrics their label. */
function displayName(m: Metric): string {
  if (typeof m !== 'string') return metricLabel(m)
  return props.dataset?.metrics.find((s) => s.metric_name === m)?.verbose_name || m
}

const keyOf = (m: Metric, index: number) =>
  typeof m === 'string' ? `s-${m}` : `a-${m.optionName}-${index}`

function commit(next: Metric[]): void {
  emit('update:modelValue', props.multiple ? next : (next[next.length - 1] ?? null))
}

function add(): void {
  editing.value = null
  editingIndex.value = null
  dialog.value = true
}

function edit(index: number): void {
  editing.value = list.value[index] ?? null
  editingIndex.value = index
  dialog.value = true
}

function remove(index: number): void {
  commit(list.value.filter((_, i) => i !== index))
}

function onSave(m: Metric): void {
  const next = [...list.value]
  if (editingIndex.value === null) next.push(m)
  else next[editingIndex.value] = m
  commit(next)
}

/** Keyboard reorder (Alt+←/→). */
function move(index: number, delta: number): void {
  const target = index + delta
  if (target < 0 || target >= list.value.length) return
  const next = [...list.value]
  const [item] = next.splice(index, 1)
  if (item !== undefined) next.splice(target, 0, item)
  commit(next)
}

/** Moving the chip re-inserts its element, which drops the focus: put it back on the moved chip. */
async function moveByKey(index: number, delta: number): Promise<void> {
  move(index, delta)
  await nextTick()
  const target = Math.max(0, Math.min(list.value.length - 1, index + delta))
  root.value?.querySelectorAll<HTMLElement>('.qd-chip-button')[target]?.focus()
}

function onChipDragStart(e: DragEvent, index: number): void {
  e.dataTransfer?.setData(INTERNAL, String(index))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}

function onDragOver(e: DragEvent): void {
  if (dragKind(e) || e.dataTransfer?.types.includes(INTERNAL)) {
    e.preventDefault()
    dropActive.value = true
  }
}

/** Drop from the dataset panel (column → ad-hoc metric, saved metric) or reorder. */
function onDrop(e: DragEvent): void {
  dropActive.value = false
  const dt = e.dataTransfer
  if (!dt) return
  e.preventDefault()
  const internal = dt.getData(INTERNAL)
  if (internal !== '') {
    const from = Number(internal)
    const chip = (e.target as HTMLElement | null)?.closest('.qd-metric-control__chip')
    const chips = [...(e.currentTarget as HTMLElement).querySelectorAll('.qd-metric-control__chip')]
    const to = chip ? chips.indexOf(chip) : list.value.length - 1
    if (to >= 0 && to !== from) move(from, to - from)
    return
  }
  const savedMetric = dt.getData(DND_METRIC)
  if (savedMetric) {
    commit([...list.value, savedMetric])
    return
  }
  const columnName = dt.getData(DND_COLUMN)
  const column = props.dataset?.columns.find((c) => c.column_name === columnName)
  if (!column) return
  commit([...list.value, adhocMetricFor(column)])
}
</script>

<style lang="scss">
.qd-metric-control {
  border-radius: 4px;
  &__chip {
    cursor: grab;
  }
  &__empty {
    opacity: 0.7;
  }
}
.qd-drop-active {
  outline: 2px dashed var(--q-primary);
  outline-offset: 2px;
}
</style>
