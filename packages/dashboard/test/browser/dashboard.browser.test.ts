import { describe, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { emptyResult, serverError, slow } from '@jentsch/mock-backend/scenarios'
import DashboardGrid from '../../src/components/dashboard/DashboardGrid.vue'
import QdDashboard from '../../src/components/dashboard/QdDashboard.vue'
import RefreshMenu from '../../src/components/dashboard/RefreshMenu.vue'
import type { GridLayoutItem } from '../../src/types'
import { expect, test } from './fixtures'
import { settle, sized, textOf } from './helpers'

const LAYOUT: GridLayoutItem[] = [
  { i: 'a', x: 0, y: 0, w: 6, h: 3 },
  { i: 'b', x: 6, y: 0, w: 6, h: 3 },
  { i: 'c', x: 0, y: 3, w: 4, h: 2 },
]

/** Grid with simple labelled boxes as items. */
const GridHarness = defineComponent({
  props: { layout: { type: Array, required: true }, editable: Boolean },
  emits: ['update:layout'],
  setup(props, { emit }) {
    return () =>
      h(
        DashboardGrid,
        {
          layout: props.layout as GridLayoutItem[],
          editable: props.editable,
          'onUpdate:layout': (l: GridLayoutItem[]) => emit('update:layout', l),
        },
        {
          item: ({ item }: { item: GridLayoutItem }) =>
            h(
              'div',
              {
                class: 'qd-test-box',
                style: 'height:100%;background:#e3f2fd;border:1px solid #90caf9;padding:8px',
              },
              item.i,
            ),
        },
      )
  },
})

describe('DashboardGrid (C-15, FR-DB-2/3)', () => {
  test('renders the layout and moves/resizes items with the keyboard', async () => {
    const onUpdate = vi.fn()
    const screen = await render(sized(GridHarness, 960, 360), {
      props: { layout: LAYOUT, editable: true, 'onUpdate:layout': onUpdate },
    })
    const a = () => document.querySelector<HTMLElement>('.qd-dashboard-grid [data-item-id="a"]')
    await expect.poll(() => a() !== null).toBe(true)
    await settle()
    await expect(page.getByTestId('qd-test-frame')).toMatchScreenshot('dashboard-grid')
    a()?.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(onUpdate.mock.calls.at(-1)?.[0].find((l: GridLayoutItem) => l.i === 'a')).toMatchObject({
      x: 0,
      y: 1,
    })
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}')
    expect(onUpdate.mock.calls.at(-1)?.[0].find((l: GridLayoutItem) => l.i === 'a')).toMatchObject({
      w: 7,
    })
    void screen
  })

  test('is not keyboard-movable in view mode', async () => {
    const onUpdate = vi.fn()
    await render(sized(GridHarness, 960, 360), {
      props: { layout: LAYOUT, editable: false, 'onUpdate:layout': onUpdate },
    })
    const a = () => document.querySelector<HTMLElement>('.qd-dashboard-grid [data-item-id="a"]')
    a()?.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(onUpdate).not.toHaveBeenCalled()
    expect(a()?.getAttribute('tabindex')).toBeNull()
  })
})

describe('Dashboard chart items (C-16, FR-GEN-1…3, FR-NF-3)', () => {
  test('loading state while data is slow', async ({ worker }) => {
    worker.use(slow('/api/v1/chart/data', 800))
    await render(sized(QdDashboard, 1280, 900), { props: { dashboardId: 2, syncUrl: false } })
    await expect
      .element(page.getByTestId('qd-item-chart-9').getByTestId('qd-loading'))
      .toBeVisible()
    await expect.element(page.getByTestId('qd-viz-line')).toBeVisible()
  })

  test('error card with retry that reloads', async ({ worker }) => {
    worker.use(serverError('/api/v1/chart/data', { once: true }))
    await render(sized(QdDashboard, 1280, 900), { props: { dashboardId: 2, syncUrl: false } })
    const errors = page.getByTestId('qd-chart-error')
    await expect.element(errors.first()).toBeVisible()
    await errors.first().getByTestId('qd-retry').click()
    await expect.poll(() => page.getByTestId('qd-chart-error').elements().length).toBe(0)
  })

  test('empty result state', async ({ worker }) => {
    worker.use(emptyResult())
    await render(sized(QdDashboard, 1280, 900), { props: { dashboardId: 2, syncUrl: false } })
    await expect.element(page.getByTestId('qd-empty-result').first()).toBeVisible()
  })

  test('missing chart (deleted) shows a hint', async ({ db }) => {
    db.charts.delete(10)
    await render(sized(QdDashboard, 1280, 900), { props: { dashboardId: 2, syncUrl: false } })
    await expect.element(page.getByTestId('qd-chart-missing')).toBeVisible()
  })
})

describe('FilterBar (C-17, FR-NF-2/3)', () => {
  test('collects changes, applies them and shows the filter badge', async () => {
    await render(sized(QdDashboard, 1280, 1000), { props: { dashboardId: 1, syncUrl: false } })
    await expect.element(page.getByTestId('qd-viz-bar')).toBeVisible()
    await expect.element(page.getByTestId('qd-filter-apply')).toBeDisabled()
    await page.getByTestId('qd-native-filter-input-NATIVE_FILTER-region').click()
    await page.getByRole('option', { name: 'EMEA' }).click()
    await userEvent.keyboard('{Escape}')
    await expect.element(page.getByTestId('qd-filter-pending')).toBeVisible()
    await settle()
    await expect(page.getByTestId('qd-filter-bar')).toMatchScreenshot('filter-bar')
    await page.getByTestId('qd-filter-apply').click()
    const badge = page.getByTestId('qd-item-chart-1').getByTestId('qd-filter-indicator-count')
    await expect.poll(() => textOf(badge)).toBe('1')
    await page.getByTestId('qd-filter-reset').click()
    await expect.element(badge).not.toBeInTheDocument()
  })

  test('required filter blocks charts until set (FR-NF-4)', async ({ db }) => {
    const f = db.dashboards.get(1)!.json_metadata.native_filter_configuration[0]!
    f.controlValues.enableEmptyFilter = true
    await render(sized(QdDashboard, 1280, 1000), { props: { dashboardId: 1, syncUrl: false } })
    await expect.element(page.getByTestId('qd-required-filter').first()).toBeVisible()
    await expect
      .poll(() => textOf(page.getByTestId('qd-required-filter').first()))
      .toMatch(/Region/)
  })
})

describe('RefreshMenu (C-18, FR-REF-1)', () => {
  test('offers the default intervals and a custom value (min. 10 s)', async () => {
    const onUpdate = vi.fn()
    const screen = await render(sized(RefreshMenu, 600, 520), {
      props: {
        modelValue: 0,
        intervals: [10, 30, 60, 300, 1800, 3600, 21600, 43200, 86400],
        lastRefreshed: new Date('2026-06-30T10:11:12Z'),
        'onUpdate:modelValue': onUpdate,
      },
    })
    await expect
      .poll(() => textOf(screen.getByTestId('qd-last-refreshed')))
      .toMatch(/Zuletzt aktualisiert: \d\d:11:12/)
    await screen.getByTestId('qd-refresh-interval').click()
    const labels = page
      .getByRole('menuitemradio')
      .elements()
      .map((e) => (e.textContent ?? '').trim())
    expect(labels).toEqual(
      [
        'Nicht aktualisieren',
        '10 Sekunden',
        '30 Sekunden',
        '1 Minute',
        '5 Minuten',
        '30 Minuten',
        '1 Stunde',
        '6 Stunden',
        '12 Stunden',
        '24 Stunden',
      ].map((l, i) => (i === 0 ? `${l}check` : l)),
    )
    await page.getByTestId('qd-refresh-option-30').click()
    expect(onUpdate).toHaveBeenLastCalledWith(30)
    await screen.getByTestId('qd-refresh-interval').click()
    await userEvent.fill(page.getByTestId('qd-refresh-custom'), '5')
    await expect.element(page.getByTestId('qd-refresh-custom-apply')).toBeDisabled()
    await userEvent.fill(page.getByTestId('qd-refresh-custom'), '45')
    await page.getByTestId('qd-refresh-custom-apply').click()
    expect(onUpdate).toHaveBeenLastCalledWith(45)
  })
})
