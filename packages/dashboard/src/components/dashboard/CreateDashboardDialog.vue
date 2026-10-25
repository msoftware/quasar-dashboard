<template>
  <q-dialog
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @before-show="init"
  >
    <q-card class="qd-create-dashboard" data-testid="qd-create-dashboard">
      <q-card-section class="text-h6">{{ t('qd.dashboard.newDialog.title') }}</q-card-section>
      <q-card-section class="column q-gutter-md q-pt-none">
        <q-input
          v-model="title"
          outlined
          dense
          autofocus
          maxlength="500"
          :label="`${t('qd.dashboard.newDialog.titleLabel')} *`"
          :rules="[(v: string) => !!v?.trim() || t('qd.validation.required')]"
          data-testid="qd-create-dashboard-title"
          @keydown.enter="submit"
        />
        <q-input
          v-model="slug"
          outlined
          dense
          clearable
          :label="t('qd.dashboard.newDialog.slug')"
          :hint="t('qd.dashboard.newDialog.slugHint')"
          :error="slugInvalid || Boolean(serverError)"
          :error-message="serverError ?? t('qd.validation.slugPattern')"
          data-testid="qd-create-dashboard-slug"
        />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn v-close-popup flat no-caps :label="t('qd.common.cancel')" />
        <q-btn
          unelevated
          no-caps
          color="primary"
          :label="t('qd.common.save')"
          :disable="!valid"
          :loading="saving"
          data-testid="qd-create-dashboard-save"
          @click="submit"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDashboardStore } from '../../stores/dashboards'
import type { Dashboard } from '../../types/domain'
import { SLUG_PATTERN } from '../../utils/slug'
import { errorMessage } from '../common/error-message'

defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [boolean]; created: [Dashboard] }>()
const { t } = useI18n()
const store = useDashboardStore()

const title = ref('')
const slug = ref<string | null>('')
const saving = ref(false)
const serverError = ref<string | null>(null)

const slugInvalid = computed(() => Boolean(slug.value) && !SLUG_PATTERN.test(slug.value ?? ''))
const valid = computed(() => title.value.trim().length > 0 && !slugInvalid.value)

function init(): void {
  title.value = ''
  slug.value = ''
  serverError.value = null
}

async function submit(): Promise<void> {
  if (!valid.value || saving.value) return
  saving.value = true
  serverError.value = null
  try {
    const created = await store.create({
      dashboard_title: title.value.trim(),
      slug: slug.value || null,
    })
    emit('created', created)
    emit('update:modelValue', false)
  } catch (e) {
    serverError.value = errorMessage(e, t)
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss">
.qd-create-dashboard {
  width: 440px;
  max-width: 95vw;
}
</style>
