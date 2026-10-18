import type { BarParams, ControlPanelSection } from '../../types/viz'
import { c, opt, STACK_OPTIONS } from '../shared/controls'
import { xyDefaults, xyPanel } from '../shared/xy'

export const barControlPanel: ControlPanelSection[] = xyPanel([
  c('orientation', 'select', {
    options: [
      opt('vertical', 'explore.options.vertical'),
      opt('horizontal', 'explore.options.horizontal'),
    ],
  }),
  c('stack', 'select', { options: STACK_OPTIONS }),
  c('show_value', 'checkbox'),
])

export function barDefaults(): Omit<BarParams, 'datasource' | 'viz_type'> {
  return { ...xyDefaults(), orientation: 'vertical', stack: 'none', show_value: false }
}
