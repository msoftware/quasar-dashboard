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
        ref="menu"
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
              class="full-width qd-time-range__modes"
              no-caps
              unelevated
              dense
              toggle-color="primary"
              :options="modeOptions"
              data-testid="qd-time-range-mode"
            />
          </q-card-section>

          <!-- grows with the mode; scrolls when the window is too low, modes and actions stay -->
          <div class="qd-time-range__body">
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
                :default-year-month="defaultYearMonth"
                :locale="dateLocale"
                data-testid="qd-time-range-date"
              />
            </q-card-section>

            <q-card-section class="q-pt-none">
              <div class="text-caption qd-time-range__caption">
                {{ t('qd.timeRange.resolved') }}
              </div>
              <div
                class="qd-time-range__preview text-body2"
                :class="{ 'text-negative': !preview.valid }"
                data-testid="qd-time-range-preview"
              >
                {{ preview.text }}
              </div>
            </q-card-section>
          </div>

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
import { computed, nextTick, ref, watch } from 'vue'
import type { QMenu } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useDashboardOptions } from '../../../composables/useDashboardApi'
import { TIME_RANGE_PRESET_KEYS, useTimeRangeLabel } from '../../../composables/useTimeRangeLabel'
import {
  addUnits,
  formatUtc,
  isNoFilter,
  LAST_PRESETS,
  NO_FILTER,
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
const menu = ref<QMenu | null>(null)
// the menu keeps its first position; a taller mode must not push "Apply" below the window
watch(mode, async () => {
  await nextTick()
  menu.value?.updatePosition()
})
const preset = ref<string>('Last week')
const start = ref<string | null>('')
const end = ref<string | null>('')
const dates = ref<{ from: string; to: string } | string | null>(null)

const PRESET_KEYS = TIME_RANGE_PRESET_KEYS
const { describe, summary: summaryOf } = useTimeRangeLabel()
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

/** Without a selection the calendar opens at the app's "now" (fixed in the demo), not the real date. */
const defaultYearMonth = computed(() => {
  const now = options.now()
  return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`
})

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

const preview = computed(() =>
  draft.value ? describe(draft.value) : { valid: false, text: t('qd.timeRange.invalid') },
)

/** Button label of the applied value. */
const summary = computed(() => summaryOf(props.modelValue))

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
    min-width: min(380px, calc(100vw - 24px));
    max-width: 460px;
    // the menu limits its height to the space in the window (Quasar sets max-height inline)
    max-height: inherit;
    display: flex;
    flex-direction: column;
  }
  &__body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
  }
  // buttons grow from their label width, so a long label ("Benutzerdefiniert") is not cut off
  &__modes .q-btn {
    flex: 1 1 auto;
  }
  &__caption {
    opacity: 0.75;
  }
  &__preview {
    font-variant-numeric: tabular-nums;
  }
}
</style>
