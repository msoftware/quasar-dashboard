import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart, LineChart, PieChart, ScatterChart, HeatmapChart } from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  DatasetComponent,
  VisualMapComponent,
  DataZoomComponent,
  ToolboxComponent,
  AriaComponent,
} from 'echarts/components'
import 'vue-echarts/style.css'

let registered = false

/** Registers the tree-shaken ECharts modules exactly once (no full `echarts` import anywhere). */
export function registerECharts(): void {
  if (registered) return
  use([
    CanvasRenderer,
    BarChart,
    LineChart,
    PieChart,
    ScatterChart,
    HeatmapChart,
    GridComponent,
    TooltipComponent,
    LegendComponent,
    TitleComponent,
    DatasetComponent,
    VisualMapComponent,
    DataZoomComponent,
    ToolboxComponent,
    AriaComponent,
  ])
  registered = true
}
