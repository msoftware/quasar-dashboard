import type { ControlPanelSection, LineParams } from '../../types/viz'
import { c, opt, STACK_OPTIONS } from '../shared/controls'
import { xyDefaults, xyPanel } from '../shared/xy'

export const lineControlPanel: ControlPanelSection[] = xyPanel([
  c('series_type', 'select', {
    options: [
      opt('line', 'explore.options.line'),
      opt('smooth', 'explore.options.smooth'),
      opt('step', 'explore.options.step'),
    ],
  }),
  c('area', 'checkbox'),
  c('stack', 'select', { options: STACK_OPTIONS }),
  c('markers', 'checkbox'),
  c('null_handling', 'select', {
    options: [
      opt('gap', 'explore.options.gap'),
      opt('zero', 'explore.options.zero'),
      opt('connect', 'explore.options.connect'),
    ],
  }),
])

export function lineDefaults(): Omit<LineParams, 'datasource' | 'viz_type'> {
  return {
    ...xyDefaults(),
    series_type: 'line',
    area: false,
    stack: 'none',
    markers: false,
    null_handling: 'gap',
  }
}
