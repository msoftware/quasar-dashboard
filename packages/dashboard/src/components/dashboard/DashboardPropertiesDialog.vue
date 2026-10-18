<template>
  <q-dialog
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @before-show="init"
  >
    <q-card class="qd-dashboard-properties" data-testid="qd-properties-dialog">
      <q-card-section class="text-h6">{{
        t('qd.dashboard.propertiesDialog.title')
      }}</q-card-section>
      <q-card-section class="column q-gutter-md q-pt-none">
        <q-input
          v-model="title"
          outlined
          dense
          maxlength="500"
          :label="`${t('qd.dashboard.propertiesDialog.dashboardTitle')} *`"
          :rules="[(v: string) => !!v?.trim() || t('qd.validation.required')]"
          data-testid="qd-properties-title"
        />
        <q-input
          v-model="slug"
          outlined
          dense
          clearable
          :label="t('qd.dashboard.propertiesDialog.slug')"
          :hint="t('qd.dashboard.newDialog.slugHint')"
          :rules="[slugRule]"
          data-testid="qd-properties-slug"
        />
        <q-input
          v-model="description"
          outlined
          dense
          autogrow
          :label="t('qd.dashboard.propertiesDialog.description')"
          data-testid="qd-properties-description"
        />
        <q-toggle
          v-model="published"
          :label="t('qd.dashboard.propertiesDialog.published')"
          data-testid="qd-properties-published"
        />
        <q-select
          v-model="colorScheme"
          outlined
          dense
          emit-value
          map-options
          :options="schemeOptions"
          :label="t('qd.dashboard.propertiesDialog.colorScheme')"
          data-testid="qd-properties-color-scheme"
        />
        <q-select
          v-model="refresh"
          outlined
          dense
          emit-value
          map-options
          :options="refreshOptions"
          :label="t('qd.dashboard.propertiesDialog.refreshFrequency')"
          data-testid="qd-properties-refresh"
        />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn v-close-popup flat no-caps :label="t('qd.common.cancel')" />
        <q-btn
          unelevated
          no-caps
          color="primary"
          :label="t('qd.common.apply')"
          :disable="!valid"
          data-testid="qd-properties-apply"
          @click="apply"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDashboardOptions } from '../../composables/useDashboardApi'
import { COLOR_SCHEME_IDS } from '../../utils/colors'
import { SLUG_PATTERN } from '../../utils/slug'
import { useDashboardView } from './context'
import { formatInterval } from './refresh'

defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()
const { t } = useI18n()
const store = useDashboardView()
const options = useDashboardOptions()

const title = ref('')
const slug = ref<string | null>(null)
const description = ref('')
const published = ref(false)
const colorScheme = ref<string | null>(null)
const refresh = ref(0)

const schemeOptions = computed(() => [
  { value: null, label: t('qd.dashboard.propertiesDialog.noColorScheme') },
  ...COLOR_SCHEME_IDS.map((id) => ({ value: id, label: t(`qd.explore.colorSchemes.${id}`) })),
])
const refreshOptions = computed(() => {
  const values = new Set([0, ...options.refreshIntervals, refresh.value])
  return [...values].sort((a, b) => a - b).map((s) => ({ value: s, label: formatInterval(s, t) }))
})
const slugRule = (v: string | null) => !v || SLUG_PATTERN.test(v) || t('qd.validation.slugPattern')
const valid = computed(
  () => title.value.trim().length > 0 && (!slug.value || SLUG_PATTERN.test(slug.value)),
)

function init(): void {
  const p = store.properties
  const m = store.metadata
  title.value = p?.dashboard_title ?? ''
  slug.value = p?.slug ?? null
  description.value = p?.description ?? ''
  published.value = p?.published ?? false
  colorScheme.value = m?.color_scheme ?? null
  refresh.value = m?.refresh_frequency ?? 0
}

/** Changes are staged in the draft and saved with the dashboard. */
function apply(): void {
  store.updateProperties({
    dashboard_title: title.value.trim(),
    slug: slug.value || null,
    description: description.value.trim() || null,
    published: published.value,
  })
  store.updateMetadata({ color_scheme: colorScheme.value, refresh_frequency: refresh.value })
  emit('update:modelValue', false)
}
</script>

<style lang="scss">
.qd-dashboard-properties {
  width: 480px;
  max-width: 95vw;
}
</style>
