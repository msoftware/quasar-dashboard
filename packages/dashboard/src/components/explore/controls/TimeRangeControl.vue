<template>
  <div class="qd-time-range">
    <q-btn
      outline
      no-caps
      align="left"
      class="full-width qd-time-range__button"
      icon="date_range"
      :label="summary"
      :disable="disable"
      :aria-label="`${label ?? t('qd.timeRange.label')}: ${summary}`"
      data-testid="qd-time-range"
    >
      <q-menu
        v-model="open"
        anchor="bottom left"
        self="top left"
        :offset="[0, 4]"
        @before-show="loadDraft"
      >
        <q-card class="qd-time-range__card" data-testid="qd-time-range-menu">
          <q-card-section class="q-pb-sm">
            <q-btn-toggle
              v-model="mode"
              spread
              no-caps
              unelevated
              dense
              toggle-color="primary"
              :options="modeOptions"
              data-testid="qd-time-range-mode"
            />
          </q-card-section>

          <q-card-section v-if="mode === 'last'" class="q-pt-none">
            <q-option-group
              v-model="preset"
              :options="presetOptions"
              type="radio"
              dense
              data-testid="qd-time-range-presets"
            />
          </q-card-section>

          <q-card-section v-else-if="mode === 'advanced'" class="q-pt-none column q-gutter-sm">
            <q-input
              v-model="start"
              dense
              outlined
              clearable
              :label="t('qd.timeRange.start')"
              :hint="t('qd.timeRange.startHint')"
              data-testid="qd-time-range-start"
            />
            <q-input
              v-model="end"
              dense
              outlined
              clearable
              :label="t('qd.timeRange.end')"
              :hint="t('qd.timeRange.endHint')"
              data-testid="qd-time-range-end"
            />
          </q-card-section>

          <q-card-section v-else-if="mode === 'custom'" class="q-pt-none flex flex-center">
            <q-date
              v-model="dates"
              range
              minimal
              mask="YYYY-MM-DD"
              :locale="dateLocale"
              data-testid="qd-time-range-date"
            />
          </q-card-section>

          <q-card-section class="q-pt-none">
            <div class="text-caption qd-time-range__caption">{{ t('qd.timeRange.resolved') }}</div>
            <div
              class="qd-time-range__preview text-body2"
              :class="{ 'text-negative': !preview.valid }"
              data-testid="qd-time-range-preview"
            >
              {{ preview.text }}
            </div>
          </q-card-section>

          <q-card-actions align="right">
            <q-btn
              v-close-popup
              flat
              no-caps
              :label="t('qd.common.cancel')"
              data-testid="qd-time-range-cancel"
            />
            <q-btn
              unelevated
              no-caps
              color="primary"
              :label="t('qd.common.apply')"
              :disable="!preview.valid"
              data-testid="qd-time-range-apply"
              @click="apply"
            />
          </q-card-actions>
        </q-card>
      </q-menu>
    </q-btn>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDashboardOptions } from '../../../composables/useDashboardApi'
import {
  addUnits,
  formatUtc,
  isNoFilter,
  LAST_PRESETS,
  NO_FILTER,
  parseTimeRange,
  RANGE_SEPARATOR,
} from '../../../utils/time-range'

type Mode = 'none' | 'last' | 'advanced' | 'custom'

const props = defineProps<{
  modelValue: string | null | undefined
  label?: string
  disable?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [string] }>()
const { t, locale } = useI18n()
const options = useDashboardOptions()

const open = ref(false)
const mode = ref<Mode>('none')
const preset = ref<string>('Last week')
const start = ref<string | null>('')
const end = ref<string | null>('')
const dates = ref<{ from: string; to: string } | string | null>(null)

const PRESET_KEYS: Record<string, string> = {
  'Last day': 'qd.timeRange.lastDay',
  'Last week': 'qd.timeRange.lastWeek',
  'Last month': 'qd.timeRange.lastMonth',
  'Last quarter': 'qd.timeRange.lastQuarter',
  'Last year': 'qd.timeRange.lastYear',
}
const DATE_ONLY_RANGE = /^(\d{4}-\d{2}-\d{2}) : (\d{4}-\d{2}-\d{2})$/

const modeOptions = computed(() => [
  {
    value: 'none',
    label: t('qd.timeRange.noFilter'),
    attrs: { 'data-testid': 'qd-time-range-mode-none' },
  },
  {
    value: 'last',
    label: t('qd.timeRange.last'),
    attrs: { 'data-testid': 'qd-time-range-mode-last' },
  },
  {
    value: 'advanced',
    label: t('qd.timeRange.advanced'),
    attrs: { 'data-testid': 'qd-time-range-mode-advanced' },
  },
  {
    value: 'custom',
    label: t('qd.timeRange.custom'),
    attrs: { 'data-testid': 'qd-time-range-mode-custom' },
  },
])
const presetOptions = computed(() =>
  LAST_PRESETS.map((p) => ({ value: p, label: t(PRESET_KEYS[p] ?? p) })),
)

const dateLocale = computed(() =>
  locale.value.startsWith('de')
    ? {
        days: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
        daysShort: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
        months: [
          'Januar',
          'Februar',
          'März',
          'April',
          'Mai',
          'Juni',
          'Juli',
          'August',
          'September',
          'Oktober',
          'November',
          'Dezember',
        ],
        monthsShort: [
          'Jan',
          'Feb',
          'Mär',
          'Apr',
          'Mai',
          'Jun',
          'Jul',
          'Aug',
          'Sep',
          'Okt',
          'Nov',
          'Dez',
        ],
        firstDayOfWeek: 1,
        format24h: true,
        pluralDay: 'Tage',
      }
    : undefined,
)

const nextDay = (iso: string) => formatUtc(addUnits(new Date(`${iso}T00:00:00Z`), 1, 'day'))
const prevDay = (iso: string) => formatUtc(addUnits(new Date(`${iso}T00:00:00Z`), -1, 'day'))

/** The expression the current draft represents. */
const draft = computed<string>(() => {
  switch (mode.value) {
    case 'last':
      return preset.value
    case 'advanced':
      return `${(start.value ?? '').trim()}${RANGE_SEPARATOR}${(end.value ?? '').trim()}`.trim()
    case 'custom': {
      const d = dates.value
      if (!d) return ''
      const from = typeof d === 'string' ? d : d.from
      const to = typeof d === 'string' ? d : d.to
      // the picked end day is included: the interval ends at the following midnight
      return `${from}${RANGE_SEPARATOR}${nextDay(to)}`
    }
    default:
      return NO_FILTER
  }
})

function describe(expr: string | null | undefined): { valid: boolean; text: string } {
  if (isNoFilter(expr)) return { valid: true, text: t('qd.timeRange.unbounded') }
  try {
    const { since, until } = parseTimeRange(expr, options.now())
    const from = since ? formatUtc(since) : t('qd.timeRange.openStart')
    const to = until ? formatUtc(until) : t('qd.timeRange.openEnd')
    return { valid: true, text: `${from} ≤ t < ${to}` }
  } catch {
    return { valid: false, text: t('qd.timeRange.invalid') }
  }
}

const preview = computed(() =>
  draft.value ? describe(draft.value) : { valid: false, text: t('qd.timeRange.invalid') },
)

/** Button label of the applied value. */
const summary = computed(() => {
  const v = props.modelValue
  if (isNoFilter(v)) return t('qd.timeRange.noFilter')
  const presetKey = PRESET_KEYS[v ?? '']
  if (presetKey) return t(presetKey)
  const info = describe(v)
  return info.valid ? info.text : (v ?? '')
})

function loadDraft(): void {
  const v = props.modelValue ?? NO_FILTER
  if (isNoFilter(v)) {
    mode.value = 'none'
  } else if (PRESET_KEYS[v]) {
    mode.value = 'last'
    preset.value = v
  } else {
    const m = DATE_ONLY_RANGE.exec(v)
    if (m?.[1] && m[2]) {
      mode.value = 'custom'
      dates.value = { from: m[1], to: prevDay(m[2]) }
    } else {
      mode.value = 'advanced'
      const [a = '', b = ''] = v.split(/\s:\s?|\s?:\s/)
      start.value = a.trim()
      end.value = b.trim()
    }
  }
}

function apply(): void {
  if (!preview.value.valid) return
  emit('update:modelValue', draft.value)
  open.value = false
}
</script>

<style lang="scss">
.qd-time-range {
  &__button .q-btn__content {
    justify-content: flex-start;
    flex-wrap: nowrap;
    text-align: left;
  }
  &__card {
    min-width: 340px;
    max-width: 420px;
  }
  &__caption {
    opacity: 0.75;
  }
  &__preview {
    font-variant-numeric: tabular-nums;
  }
}
</style>
