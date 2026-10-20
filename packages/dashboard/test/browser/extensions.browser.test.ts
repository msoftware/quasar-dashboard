/* eslint-disable vue/one-component-per-file -- small harness components exercise the public slots */
import { describe, vi } from 'vitest'
import { defineComponent, h, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { QItem, QItemSection, QBtn } from 'quasar'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { serverError } from '@jentsch/mock-backend/scenarios'
// public API only – exactly what a host app imports
import {
  ApiError,
  isApiError,
  isAbortError,
  listVizPlugins,
  getVizPlugin,
  registerVizType,
  useDashboardApi,
  QdChartBuilder,
  QdChartList,
  QdChartRenderer,
  QdDashboard,
  QdDashboardList,
  type ChartItemMenuSlotProps,
  type ChartParams,
  type DashboardListItem,
  type QueryResult,
  type VizPlugin,
} from '../../src'
import ControlRenderer from '../../src/components/explore/controls/ControlRenderer.vue'
import { registerBuiltinVizTypes } from '../../src/viz/builtins'
import { expect, test } from './fixtures'
import { sized, textOf } from './helpers'

/** Merges host texts into the global vue-i18n instance, then renders `child`. */
function withMessages(child: Component, messages: Record<string, unknown>): Component {
  return defineComponent({
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const { mergeLocaleMessage } = useI18n({ useScope: 'global' })
      mergeLocaleMessage('de', messages)
      return () => h(child, attrs, slots)
    },
  })
}

describe('public API: errors and types', () => {
  test('ApiError is exported and identifies failed requests', async ({ worker }) => {
    worker.use(serverError('/api/v1/chart/', { once: true }))
    let caught: unknown = null
    const Probe = defineComponent({
      setup() {
        const api = useDashboardApi()
        void api.charts.list().catch((e: unknown) => (caught = e))
        return () => h('div', 'probe')
      },
    })
    await render(Probe)
    await expect.poll(() => caught !== null).toBe(true)
    expect(caught).toBeInstanceOf(ApiError)
    expect(isApiError(caught)).toBe(true)
    expect(isAbortError(caught)).toBe(false)
    expect((caught as ApiError).status).toBe(500)
    expect((caught as ApiError).kind).toBe('http')
  })
})

describe('custom viz types (open VizType)', () => {
  /** A minimal plugin: no cast needed for the type name any more. */
  const kpi: VizPlugin = {
    type: 'kpi_text',
    labelKey: 'explore.viz.kpi_text.name',
    icon: 'tag',
    controlPanel: [
      {
        titleKey: 'explore.sections.query',
        tab: 'data',
        controls: [{ name: 'metric', type: 'metric', labelKey: 'explore.controls.metric' }],
      },
    ],
    defaults: () => ({ metric: null, adhoc_filters: [], time_range: 'No filter' }),
    validate: () => [],
    buildQuery: (p) => [
      { columns: [], metrics: p.metric ? [p.metric as string] : [], filters: [] },
    ],
    component: defineComponent({
      // all VizComponentProps must be declared, otherwise they fall through as DOM attributes
      props: {
        params: { type: Object, required: true },
        results: { type: Array, required: true },
        width: Number,
        height: Number,
        dataset: { type: Object, default: null },
      },
      setup(props) {
        return () => {
          const row = (props.results as QueryResult[])[0]?.data[0] ?? {}
          return h(
            'div',
            { 'data-testid': 'qd-viz-kpi_text' },
            `KPI: ${String(Object.values(row)[0])}`,
          )
        }
      },
    }),
  }
  const texts = {
    qd: { explore: { viz: { kpi_text: { name: 'Kennzahl', description: 'Eine Zahl als Text' } } } },
  }

  test('appears in the gallery and the chart list filter, renders and is saved by the backend', async ({
    db,
  }) => {
    registerVizType(kpi)
    expect(getVizPlugin('kpi_text')?.icon).toBe('tag')
    expect(listVizPlugins().map((p) => p.type)).toContain('kpi_text')

    // gallery (builder)
    const builder = await render(sized(withMessages(QdChartBuilder, texts), 1280, 800), {
      props: { datasetId: 1 },
    })
    await expect
      .element(page.getByTestId('qd-viz-gallery').getByTestId('qd-viz-kpi_text'))
      .toBeVisible()
    expect(textOf(page.getByTestId('qd-viz-gallery').getByTestId('qd-viz-kpi_text'))).toContain(
      'Kennzahl',
    )
    builder.unmount()

    // rendering through the registry
    const params: ChartParams = { viz_type: 'kpi_text', datasource: '1__table', metric: 'count' }
    await render(sized(QdChartRenderer, 400, 200), { props: { params } })
    await expect.poll(() => textOf(page.getByTestId('qd-viz-kpi_text'))).toBe('KPI: 5000')

    // saved charts of the custom type are listed with its name and can be filtered
    const id = db.nextId('charts')
    db.charts.set(id, {
      ...structuredClone(db.charts.get(1)!),
      id,
      slice_name: 'Meine Kennzahl',
      viz_type: 'kpi_text',
      params,
    })
    await render(sized(withMessages(QdChartList, texts), 1100, 600))
    await expect.poll(() => textOf(page.getByTestId('qd-chart-table'))).toContain('Kennzahl')
    await page.getByTestId('qd-chart-viz-filter').click()
    await expect.element(page.getByRole('option', { name: 'Kennzahl' })).toBeVisible()
  })
})

describe('control descriptions (descriptionKey)', () => {
  test('are shown below the control and linked via aria-describedby', async () => {
    registerBuiltinVizTypes() // normally done by the plugin install
    const control = getVizPlugin('pie')!
      .controlPanel.flatMap((s) => s.controls)
      .find((c) => c.name === 'others_threshold')!
    expect(control.descriptionKey).toBe('explore.descriptions.others_threshold')
    await render(sized(ControlRenderer, 420, 140), {
      props: {
        control,
        params: { viz_type: 'pie', datasource: '1__table', others_threshold: 5 },
        dataset: null,
      },
    })
    const description = page.getByTestId('qd-control-description')
    await expect.element(description).toBeVisible()
    expect(textOf(description)).toContain('Sonstige')
    const group = page.getByTestId('qd-control-others_threshold').element()
    expect(group.getAttribute('aria-describedby')).toBe(description.element().id)
  })
})

describe('extension slots', () => {
  const item = (label: string, testid: string, onClick: () => void) =>
    h(QItem, { clickable: true, 'data-testid': testid, onClick }, () => [
      h(QItemSection, () => label),
    ])

  test('QdDashboard: header actions, header menu and chart item menu', async () => {
    const onHeader = vi.fn()
    const onMenu = vi.fn()
    const onItem = vi.fn()
    const Harness = defineComponent({
      setup() {
        return () =>
          h(
            QdDashboard,
            { dashboardId: 2, syncUrl: false },
            {
              'header-actions': ({ dashboard }: { dashboard: { dashboard_title: string } }) =>
                h(QBtn, {
                  label: `PDF ${dashboard.dashboard_title}`,
                  'data-testid': 'host-header-pdf',
                  onClick: onHeader,
                }),
              menu: () => item('Teilen', 'host-menu-share', onMenu),
              'item-menu': (p: ChartItemMenuSlotProps) =>
                item(`Kommentar ${p.chart?.slice_name}`, 'host-item-comment', () => onItem(p)),
            },
          )
      },
    })
    await render(sized(Harness, 1280, 800))
    await expect.element(page.getByTestId('qd-viz-line')).toBeVisible()

    await page.getByTestId('host-header-pdf').click()
    expect(onHeader).toHaveBeenCalled()
    expect(textOf(page.getByTestId('host-header-pdf'))).toContain('Web Traffic')

    await page.getByTestId('qd-dashboard-menu').click()
    await page.getByTestId('host-menu-share').click()
    expect(onMenu).toHaveBeenCalled()

    await page.getByTestId('qd-item-chart-9').getByTestId('qd-item-menu').click()
    await expect.element(page.getByTestId('host-item-comment')).toBeVisible()
    expect(textOf(page.getByTestId('host-item-comment'))).toContain('Daily Visits by Device')
    await page.getByTestId('host-item-comment').click()
    expect(onItem).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({ id: 'chart-9' }),
        editMode: false,
      }),
    )
  })

  test('QdChartList row actions and QdDashboardList actions', async () => {
    const onChart = vi.fn()
    const list = await render(
      sized(
        defineComponent({
          setup: () => () =>
            h(QdChartList, null, {
              'row-actions': ({ chart }: { chart: { id: number } }) =>
                h(QBtn, {
                  icon: 'star',
                  'data-testid': 'host-row-star',
                  onClick: () => onChart(chart.id),
                }),
            }),
        }),
        1100,
        600,
      ),
    )
    await expect
      .poll(() => document.querySelectorAll('[data-testid="host-row-star"]').length)
      .toBe(10)
    await page.getByTestId('host-row-star').first().click()
    expect(onChart).toHaveBeenCalledTimes(1)
    list.unmount()

    const onDashboard = vi.fn()
    await render(
      sized(
        defineComponent({
          setup: () => () =>
            h(QdDashboardList, null, {
              actions: ({ dashboard }: { dashboard: DashboardListItem }) =>
                h(QBtn, {
                  icon: 'share',
                  'data-testid': 'host-dashboard-share',
                  onClick: () => onDashboard(dashboard.id),
                }),
            }),
        }),
        1100,
        700,
      ),
    )
    await expect.element(page.getByTestId('qd-dashboard-card-1')).toBeVisible()
    await page.getByTestId('qd-dashboard-card-1').getByTestId('host-dashboard-share').click()
    expect(onDashboard).toHaveBeenCalledWith(1)
  })

  test('QdChartBuilder header actions get chart, params and dirty state', async () => {
    const seen: Array<{ dirty: boolean; viz: string }> = []
    await render(
      sized(
        defineComponent({
          setup: () => () =>
            h(
              QdChartBuilder,
              { chartId: 1 },
              {
                'header-actions': (p: { params: ChartParams; dirty: boolean }) => {
                  seen.push({ dirty: p.dirty, viz: p.params.viz_type })
                  return h(QBtn, { label: 'Vorlage', 'data-testid': 'host-builder-template' })
                },
              },
            ),
        }),
        1280,
        800,
      ),
    )
    await expect.element(page.getByTestId('host-builder-template')).toBeVisible()
    await expect.poll(() => seen.at(-1)).toEqual({ dirty: false, viz: 'bar' })
  })
})
