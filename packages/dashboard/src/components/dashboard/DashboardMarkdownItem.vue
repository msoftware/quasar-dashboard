<template>
  <q-card
    flat
    :bordered="background === 'card' || store.editMode"
    class="qd-dashboard-item qd-dashboard-item--markdown column no-wrap"
    :class="{ 'qd-dashboard-item--transparent': background === 'transparent' }"
    :data-testid="`qd-item-${item.id}`"
    role="region"
    :aria-label="t('qd.dashboard.markdown.label')"
    @dblclick="store.editMode && (editor = true)"
  >
    <div v-if="store.editMode" class="qd-dashboard-item__header row items-center no-wrap q-px-sm">
      <q-icon
        name="drag_indicator"
        class="qd-drag-handle q-mr-xs"
        size="20px"
        :aria-label="t('qd.common.dragHandle')"
        data-testid="qd-drag-handle"
      />
      <div class="col text-caption">{{ t('qd.dashboard.markdown.label') }}</div>
      <q-btn
        flat
        round
        dense
        size="sm"
        icon="edit"
        class="qd-no-drag"
        :aria-label="t('qd.dashboard.markdown.editTitle')"
        data-testid="qd-markdown-edit"
        @click="editor = true"
      />
      <q-btn
        flat
        round
        dense
        size="sm"
        icon="delete"
        class="qd-no-drag"
        :aria-label="t('qd.dashboard.item.remove')"
        data-testid="qd-item-remove"
        @click="store.removeItem(item.id)"
      />
    </div>
    <div class="col qd-dashboard-item__body q-px-md q-py-sm">
      <markdown-view :source="item.markdown" />
    </div>
    <markdown-editor-dialog
      v-model="editor"
      :source="item.markdown"
      :background="background"
      @apply="(v) => store.updateItem(item.id, v)"
    />
  </q-card>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { MarkdownDashboardItem } from '../../types/domain'
import { useDashboardView } from './context'
import MarkdownEditorDialog from './MarkdownEditorDialog.vue'
import MarkdownView from './MarkdownView.vue'

const props = defineProps<{ item: MarkdownDashboardItem }>()
const { t } = useI18n()
const store = useDashboardView()
const editor = ref(false)
const background = computed(() => props.item.background ?? 'card')
</script>

<style lang="scss">
.qd-dashboard-item--transparent {
  background: transparent;
  overflow: auto;
}
.qd-dashboard-item--markdown .qd-dashboard-item__body {
  overflow: auto;
}
</style>
