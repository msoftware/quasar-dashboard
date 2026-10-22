import type {
  ChartParams,
  ControlConfig,
  ControlContext,
  ControlOption,
  ControlPanelSection,
} from '../../types/viz'
import type { TimeGrain } from '../../types/query'
import { dateFormatTooCoarse } from '../../utils/format'
import { isTemporal } from './query'

/** i18n key of a control label (below `qd.`). */
export const controlLabel = (name: string) => `explore.controls.${name}`

/** i18n key of a control's help text (below `qd.`), shown below the control. */
export const controlDescription = (name: string) => `explore.descriptions.${name}`

export const opt = (value: string | number | boolean, labelKey?: string): ControlOption =>
  labelKey ? { value, labelKey } : { value, label: String(value) }

export const LEGEND_POSITIONS: ControlOption[] = [
  opt('top', 'explore.options.top'),
  opt('bottom', 'explore.options.bottom'),
  opt('left', 'explore.options.left'),
  opt('right', 'explore.options.right'),
]

export const STACK_OPTIONS: ControlOption[] = [
  opt('none', 'explore.options.stackNone'),
  opt('stack', 'explore.options.stackStack'),
  opt('expand', 'explore.options.stackExpand'),
]

/** Time grain is shown only if the grouped column is temporal (FR-EX-6). */
export const temporalColumnVisible =
  (...names: string[]) =>
  (p: ChartParams, ctx: ControlContext): boolean =>
    names.some((n) => isTemporal(ctx.dataset, p[n] as string | null)) ||
    names.some(
      (n) => Array.isArray(p[n]) && (p[n] as string[]).some((c) => isTemporal(ctx.dataset, c)),
    )

export function c(
  name: string,
  type: ControlConfig['type'],
  extra: Partial<ControlConfig> = {},
): ControlConfig {
  return { name, type, labelKey: controlLabel(name), ...extra }
}

/** Time column, time grain (optional) and time range. */
export function timeSection(
  grainVisibleWhen?: ControlConfig['visibleWhen'],
  grainRequired = false,
): ControlPanelSection {
  const controls: ControlConfig[] = [
    c('granularity_sqla', 'granularity', { columnKind: 'temporal', clearable: true }),
  ]
  if (grainVisibleWhen !== undefined || grainRequired) {
    controls.push(
      c('time_grain_sqla', 'time_grain', {
        required: grainRequired,
        clearable: !grainRequired,
        ...(grainVisibleWhen && { visibleWhen: grainVisibleWhen }),
      }),
    )
  }
  controls.push(c('time_range', 'time_range'))
  return { titleKey: 'explore.sections.time', tab: 'data', controls }
}

export const filtersSection = (): ControlPanelSection => ({
  titleKey: 'explore.sections.filters',
  tab: 'data',
  controls: [c('adhoc_filters', 'adhoc_filters')],
})

/** Shared "customize" controls: title, color scheme, number/date format, legend. */
export function appearanceSection(
  opts: { legend?: boolean; dateFormat?: boolean } = {},
): ControlPanelSection {
  const controls: ControlConfig[] = [
    c('show_title', 'checkbox'),
    c('color_scheme', 'color_scheme'),
    c('number_format', 'number_format'),
  ]
  if (opts.dateFormat ?? true)
    controls.push(
      c('date_format', 'date_format', {
        warningWhen: (p) =>
          dateFormatTooCoarse(p.date_format as string | null, p.time_grain_sqla as TimeGrain | null)
            ? 'explore.dateFormatTooCoarse'
            : null,
      }),
    )
  if (opts.legend ?? true) {
    controls.push(c('show_legend', 'checkbox'))
    controls.push(
      c('legend_position', 'select', {
        options: LEGEND_POSITIONS,
        visibleWhen: (p) => p.show_legend !== false,
      }),
    )
  }
  return { titleKey: 'explore.sections.appearance', tab: 'customize', controls }
}
