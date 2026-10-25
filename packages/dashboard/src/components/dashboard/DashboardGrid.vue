<template>
  <div
    ref="root"
    class="qd-dashboard-grid"
    :class="{ 'qd-dashboard-grid--editable': editable, 'qd-dashboard-grid--drop': dropActive }"
    data-testid="qd-dashboard-grid"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <!-- narrow screens: items stacked in one column (display only, the layout is not changed) -->
    <div v-if="stacked" class="qd-dashboard-grid__stack column no-wrap q-gutter-y-sm">
      <div
        v-for="item in sortedLayout"
        :key="item.i"
        class="qd-dashboard-grid__stacked-item"
        :style="{ height: `${item.h * rowHeight + (item.h - 1) * margin}px` }"
        :data-item-id="item.i"
      >
        <slot name="item" :item="item" />
      </div>
    </div>

    <grid-layout
      v-else
      v-model:layout="local"
      :col-num="cols"
      :row-height="rowHeight"
      :margin="[margin, margin]"
      :is-draggable="editable"
      :is-resizable="editable"
      :vertical-compact="true"
      :use-css-transforms="true"
      @layout-updated="onLayoutUpdated"
    >
      <grid-item
        v-for="item in local"
        :key="item.i"
        :i="item.i"
        :x="item.x"
        :y="item.y"
        :w="item.w"
        :h="item.h"
        :min-w="item.minW ?? 2"
        :min-h="item.minH ?? 2"
        drag-allow-from=".qd-drag-handle"
        drag-ignore-from=".qd-no-drag"
        class="qd-dashboard-grid__item"
        :data-item-id="item.i"
        :data-x="item.x"
        :data-y="item.y"
        :data-w="item.w"
        :data-h="item.h"
        :tabindex="editable ? 0 : undefined"
        :aria-keyshortcuts="
          editable
            ? 'ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown'
            : undefined
        "
        @keydown="onKeydown($event, String(item.i))"
      >
        <slot name="item" :item="toGridItem(item)" />
      </grid-item>
    </grid-layout>
  </div>
</template>

<script setup lang="ts">
/**
 * Adapter around the grid library. This is the ONLY module that imports `grid-layout-plus`; the
 * props/events (`layout`, `editable`, `cols`, `rowHeight`, `@update:layout`) are library neutral so
 * the implementation can be swapped (e.g. gridstack.js).
 */
import { computed, ref, watch } from 'vue'
import { GridItem, GridLayout } from 'grid-layout-plus'
import { useQuasar } from 'quasar'
import type { GridLayoutItem } from '../../types/domain'
import { GRID_MARGIN, layoutKey, nudgeItem } from '../../utils/grid'

/** Breakpoint below which the items are stacked (Quasar `xs`). */
const STACK_BELOW = 600

interface LibItem {
  i: string | number
  x: number
  y: number
  w: number
  h: number
  minW?: number
  minH?: number
}

const props = withDefaults(
  defineProps<{
    layout: GridLayoutItem[]
    editable?: boolean
    cols?: number
    rowHeight?: number
    margin?: number
    /** MIME type accepted from external drag sources (elements panel). */
    dropType?: string
  }>(),
  {
    editable: false,
    cols: 12,
    rowHeight: 50,
    margin: GRID_MARGIN,
    dropType: 'application/x-qd-dashboard-element',
  },
)
const emit = defineEmits<{
  /** `record: false` = the grid only compacted a layout it was given (no user change). */
  'update:layout': [GridLayoutItem[], { record: boolean }?]
  /** External element dropped at a grid position. */
  drop: [{ x: number; y: number; data: string }]
}>()

const $q = useQuasar()
const root = ref<HTMLElement | null>(null)
const dropActive = ref(false)

const toLib = (items: GridLayoutItem[]): LibItem[] => items.map((l) => ({ ...l }))
const local = ref<LibItem[]>(toLib(props.layout))
/**
 * The library compacts every layout it receives and reports the result like a drag. Such a report
 * (on mount and after a new layout from outside, e.g. a keyboard move, a drop or undo) is only a
 * normalization and must not become an undo step of its own.
 */
let external = true
watch(
  () => props.layout,
  (next) => {
    if (layoutKey(next) !== layoutKey(fromLib(local.value)) || next.length !== local.value.length) {
      external = true
      local.value = toLib(next)
    }
  },
  { deep: true },
)

function fromLib(items: LibItem[]): GridLayoutItem[] {
  return items.map((l) => ({
    i: String(l.i),
    x: l.x,
    y: l.y,
    w: l.w,
    h: l.h,
    ...(l.minW !== undefined && { minW: l.minW }),
    ...(l.minH !== undefined && { minH: l.minH }),
  }))
}

const toGridItem = (l: LibItem): GridLayoutItem => fromLib([l])[0] as GridLayoutItem

/** FR-DB-2: below the Quasar `xs` breakpoint (viewport) the items are stacked. */
const stacked = computed(() => $q.screen.width > 0 && $q.screen.width < STACK_BELOW)
const sortedLayout = computed(() => [...props.layout].sort((a, b) => a.y - b.y || a.x - b.x))

/** End of a drag/resize interaction: emit the new geometry. */
function onLayoutUpdated(items: LibItem[]): void {
  const next = fromLib(items)
  const record = !external
  external = false
  if (layoutKey(next) !== layoutKey(props.layout)) emit('update:layout', next, { record })
}

/** Keyboard move (arrows) and resize (Shift+arrows) for a focused item (a11y). */
function onKeydown(e: KeyboardEvent, id: string): void {
  if (!props.editable || e.target !== e.currentTarget) return
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
    e.key
  ]
  if (!step) return
  e.preventDefault()
  const [dx, dy] = step as [number, number]
  const delta = e.shiftKey ? { dw: dx, dh: dy } : { dx, dy }
  emit('update:layout', nudgeItem(props.layout, id, delta, props.cols))
}

function cellFromEvent(e: DragEvent): { x: number; y: number } {
  const rect = root.value?.getBoundingClientRect()
  if (!rect) return { x: 0, y: 0 }
  const colWidth = (rect.width - props.margin) / props.cols
  const x = Math.max(0, Math.min(props.cols - 1, Math.floor((e.clientX - rect.left) / colWidth)))
  const y = Math.max(0, Math.floor((e.clientY - rect.top) / (props.rowHeight + props.margin)))
  return { x, y }
}

function onDragOver(e: DragEvent): void {
  if (!props.editable || !e.dataTransfer?.types.includes(props.dropType)) return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'copy'
  dropActive.value = true
}

function onDragLeave(): void {
  dropActive.value = false
}

function onDrop(e: DragEvent): void {
  dropActive.value = false
  const data = e.dataTransfer?.getData(props.dropType)
  if (!props.editable || !data) return
  e.preventDefault()
  emit('drop', { ...cellFromEvent(e), data })
}
</script>

<style lang="scss">
.qd-dashboard-grid {
  position: relative;
  min-height: 120px;
  &--editable {
    background-image: linear-gradient(rgba(127, 127, 127, 0.08) 1px, transparent 1px);
    background-size: 100% 58px;
    border-radius: 4px;
  }
  &--drop {
    outline: 2px dashed var(--q-primary);
    outline-offset: 2px;
  }
  &__item:focus-visible {
    outline: 2px solid var(--q-primary);
    outline-offset: 2px;
  }
  &__stacked-item {
    width: 100%;
  }
  .vgl-item--placeholder {
    background: var(--q-primary);
    opacity: 0.2;
    border-radius: 4px;
  }
}
</style>
