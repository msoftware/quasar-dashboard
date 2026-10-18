<template>
  <q-dialog
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @before-show="init"
  >
    <q-card class="qd-markdown-editor" data-testid="qd-markdown-editor">
      <q-card-section class="text-h6">{{ t('qd.dashboard.markdown.editTitle') }}</q-card-section>
      <q-card-section class="row q-col-gutter-md q-pt-none">
        <div class="col-12 col-md-6">
          <q-input
            v-model="text"
            type="textarea"
            outlined
            autogrow
            autofocus
            input-style="min-height: 280px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
            :label="t('qd.dashboard.markdown.source')"
            data-testid="qd-markdown-input"
          />
          <q-option-group
            v-model="bg"
            class="q-mt-sm"
            inline
            dense
            :options="[
              { value: 'card', label: t('qd.dashboard.markdown.backgroundCard') },
              { value: 'transparent', label: t('qd.dashboard.markdown.backgroundTransparent') },
            ]"
          />
        </div>
        <div class="col-12 col-md-6">
          <div class="text-caption q-mb-xs">{{ t('qd.dashboard.markdown.preview') }}</div>
          <div class="qd-markdown-editor__preview q-pa-sm" data-testid="qd-markdown-preview">
            <markdown-view :source="text" />
          </div>
        </div>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn v-close-popup flat no-caps :label="t('qd.common.cancel')" />
        <q-btn
          unelevated
          no-caps
          color="primary"
          :label="t('qd.common.apply')"
          data-testid="qd-markdown-apply"
          @click="apply"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import MarkdownView from './MarkdownView.vue'

const props = defineProps<{
  modelValue: boolean
  source: string
  background: 'transparent' | 'card'
}>()
const emit = defineEmits<{
  'update:modelValue': [boolean]
  apply: [{ markdown: string; background: 'transparent' | 'card' }]
}>()
const { t } = useI18n()

const text = ref('')
const bg = ref<'transparent' | 'card'>('card')

function init(): void {
  text.value = props.source
  bg.value = props.background
}

function apply(): void {
  emit('apply', { markdown: text.value, background: bg.value })
  emit('update:modelValue', false)
}
</script>

<style lang="scss">
.qd-markdown-editor {
  width: 960px;
  max-width: 95vw;
  &__preview {
    min-height: 280px;
    border: 1px solid var(--qd-border);
    border-radius: 4px;
  }
}
</style>
