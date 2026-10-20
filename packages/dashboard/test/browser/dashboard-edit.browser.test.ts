import { describe, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { slow } from '@jentsch/mock-backend/scenarios'
import QdDashboard from '../../src/components/dashboard/QdDashboard.vue'
import { expect, test } from './fixtures'
import { settle, sized, textOf } from './helpers'

const itemCount = () => document.querySelectorAll('.qd-dashboard-grid [data-item-id]').length

describe('QdDashboard edit mode (FR-DB-2…4, FR-NF-1)', () => {
  test('adds charts and markdown, edits markdown, overrides titles, undo/redo, saves', async ({
    db,
  }) => {
    const onSaved = vi.fn()
    const onEditChange = vi.fn()
    await render(sized(QdDashboard, 1280, 900), {
      props: { dashboardId: 2, syncUrl: false, onSaved, onEditChange },
    })
    await expect.element(page.getByTestId('qd-viz-line')).toBeVisible()
    await page.getByTestId('qd-dashboard-edit').click()
    expect(onEditChange).toHaveBeenLastCalledWith(true)
    await expect.element(page.getByTestId('qd-elements-panel')).toBeVisible()

    // elements panel: search and add a chart
    await page.getByTestId('qd-elements-search').fill('share')
    await expect
      .poll(() => document.querySelectorAll('[data-testid^="qd-element-chart-"]').length)
      .toBe(1)
    await page.getByTestId('qd-element-chart-3').click()
    await expect.poll(itemCount).toBe(3)
    await page.getByTestId('qd-elements-search').fill('')

    // markdown element + editor dialog
    await page.getByTestId('qd-elements-tab-layout').click()
    await page.getByTestId('qd-element-markdown').click()
    await expect.poll(itemCount).toBe(4)
    await page.getByTestId('qd-markdown-edit').last().click()
    await expect.element(page.getByTestId('qd-markdown-editor')).toBeVisible()
    await page
      .getByTestId('qd-markdown-input')
      .fill('## Hallo\n\n<script>alert(1)</script>**fett**')
    await expect
      .poll(() => textOf(page.getByTestId('qd-markdown-preview')))
      .toBe('Hallo <script>alert(1)</script>fett')
    // raw HTML is shown as text (markdown-it html: false), never executed
    expect(document.querySelector('[data-testid="qd-markdown-preview"] script')).toBeNull()
    expect(document.querySelector('[data-testid="qd-markdown-preview"] strong')?.textContent).toBe(
      'fett',
    )
    await settle(100)
    await expect(page.getByTestId('qd-markdown-editor')).toMatchScreenshot('markdown-editor')
    await page.getByTestId('qd-markdown-apply').click()
    await expect.element(page.getByTestId('qd-markdown-editor')).not.toBeInTheDocument()

    // title override via the item menu
    await page.getByTestId('qd-item-chart-9').getByTestId('qd-item-menu').click()
    await page.getByTestId('qd-item-override-title').click()
    await page.getByRole('dialog').getByRole('textbox').fill('Besuche')
    await page.getByTestId('qd-confirm-ok').click()
    await expect.poll(() => textOf(page.getByTestId('qd-item-chart-9'))).toMatch(/Besuche/)

    // undo / redo
    await page.getByTestId('qd-undo').click()
    await expect.poll(() => textOf(page.getByTestId('qd-item-chart-9'))).not.toMatch(/Besuche/)
    await page.getByTestId('qd-redo').click()
    await expect.poll(() => textOf(page.getByTestId('qd-item-chart-9'))).toMatch(/Besuche/)

    // remove an item via the menu
    await page.getByTestId('qd-item-chart-3').getByTestId('qd-item-menu').click()
    await page.getByRole('menu').getByTestId('qd-item-remove').click()
    await expect.poll(itemCount).toBe(3)

    await page.getByTestId('qd-dashboard-save').click()
    await expect.poll(() => onSaved.mock.calls.length).toBe(1)
    expect(onEditChange).toHaveBeenLastCalledWith(false)
    const saved = db.dashboards.get(2)!.position_json.items
    expect(saved).toHaveLength(3)
    expect(saved.find((i) => i.id === 'chart-9')).toMatchObject({ titleOverride: 'Besuche' })
    expect(saved.some((i) => i.type === 'markdown' && i.markdown.includes('**fett**'))).toBe(true)
  })

  test('properties dialog changes title, slug and refresh; invalid slug is rejected', async ({
    db,
  }) => {
    await render(sized(QdDashboard, 1280, 900), {
      props: { dashboardId: 2, syncUrl: false, edit: true },
    })
    await expect.element(page.getByTestId('qd-edit-badge')).toBeVisible()
    await page.getByTestId('qd-dashboard-properties').click()
    await expect.element(page.getByTestId('qd-properties-dialog')).toBeVisible()
    await page.getByTestId('qd-properties-title').fill('Traffic')
    await page.getByTestId('qd-properties-slug').fill('Bad Slug')
    await expect.element(page.getByTestId('qd-properties-apply')).toBeDisabled()
    await page.getByTestId('qd-properties-slug').fill('traffic')
    await page.getByTestId('qd-properties-description').fill('Besucher je Seite')
    await page.getByTestId('qd-properties-published').click()
    await settle(100)
    await expect(page.getByTestId('qd-properties-dialog')).toMatchScreenshot('properties-dialog')
    await page.getByTestId('qd-properties-apply').click()
    await expect.poll(() => textOf(page.getByTestId('qd-dashboard-title'))).toBe('Traffic')
    await page.getByTestId('qd-dashboard-save').click()
    await expect.poll(() => db.dashboards.get(2)!.dashboard_title).toBe('Traffic')
    expect(db.dashboards.get(2)).toMatchObject({
      slug: 'traffic',
      description: 'Besucher je Seite',
    })
  })

  test('the empty state points to the elements panel in edit mode', async () => {
    await render(sized(QdDashboard, 1280, 700), { props: { dashboardId: 3, syncUrl: false } })
    await expect
      .poll(() => textOf(page.getByTestId('qd-dashboard-empty')))
      .toMatch(/Wechseln Sie in den Bearbeitungsmodus/)
    await page.getByTestId('qd-dashboard-edit').click()
    await expect
      .poll(() => textOf(page.getByTestId('qd-dashboard-empty')))
      .toMatch(/Elemente-Panel/)
  })

  test('discarding restores the saved layout', async ({ db }) => {
    await render(sized(QdDashboard, 1280, 900), {
      props: { dashboardId: 2, syncUrl: false, edit: true },
    })
    await expect.element(page.getByTestId('qd-elements-panel')).toBeVisible()
    await page.getByTestId('qd-elements-tab-layout').click()
    await page.getByTestId('qd-element-markdown').click()
    await expect.poll(itemCount).toBe(3)
    await page.getByTestId('qd-dashboard-discard').click()
    await expect.poll(itemCount).toBe(2)
    expect(db.dashboards.get(2)!.position_json.items).toHaveLength(2)
  })
})

/** Shows/hides the dashboard inside one app (like a route change: the Pinia store survives). */
const RemountHarness = defineComponent({
  props: { show: { type: Boolean, required: true } },
  setup(props) {
    return () =>
      props.show ? h(QdDashboard, { dashboardId: 2, syncUrl: false }) : h('div', 'hidden')
  },
})

describe('QdDashboard remount', () => {
  test('opening the same dashboard again loads its charts', async ({ worker }) => {
    const screen = await render(sized(RemountHarness, 1280, 900), { props: { show: true } })
    await expect.element(page.getByTestId('qd-viz-line')).toBeVisible()
    await screen.rerender({ show: false })
    await expect.element(page.getByTestId('qd-viz-line')).not.toBeInTheDocument()

    // smoke test of a remount in the same app; the stuck-"loading" race itself is covered by the
    // store unit test "a second load starts from scratch"
    worker.use(slow('/api/v1/dashboard/2', 300), slow('/api/v1/chart/data', 150))
    await screen.rerender({ show: true })
    await expect.element(page.getByTestId('qd-viz-line')).toBeVisible()
    await expect.element(page.getByTestId('qd-viz-bar')).toBeVisible()
    await expect.poll(() => document.querySelectorAll('[data-testid="qd-loading"]').length).toBe(0)
  })
})

describe('FilterConfigDialog (FR-NF-1)', () => {
  test('adds a range filter, edits and removes filters, saves immediately', async ({ db }) => {
    await render(sized(QdDashboard, 1280, 1000), {
      props: { dashboardId: 1, syncUrl: false, edit: true },
    })
    await page.getByTestId('qd-dashboard-manage-filters').click()
    await expect.element(page.getByTestId('qd-filter-config')).toBeVisible()
    await settle(150)
    await expect(page.getByTestId('qd-filter-config')).toMatchScreenshot('filter-config')

    // new numeric range filter on quantity
    await page.getByTestId('qd-filter-config-add').click()
    await page.getByTestId('qd-filter-config-name').fill('Menge')
    await page.getByTestId('qd-filter-config-type').click()
    await page.getByRole('option', { name: 'Zahlenbereich' }).click()
    await page.getByTestId('qd-filter-config-column').click()
    await page.getByRole('option', { name: 'quantity', exact: true }).click()
    await page.getByTestId('qd-filter-config-required').click()

    // an empty name blocks saving
    await page.getByTestId('qd-filter-config-name').fill('')
    await expect.element(page.getByTestId('qd-filter-config-save')).toBeDisabled()
    await page.getByTestId('qd-filter-config-name').fill('Menge')

    // remove the time grain filter
    await page.getByTestId('qd-filter-config-remove-2').click()
    await page.getByTestId('qd-filter-config-save').click()
    await expect.element(page.getByTestId('qd-filter-config')).not.toBeInTheDocument()

    const saved = db.dashboards.get(1)!.json_metadata.native_filter_configuration
    expect(saved.map((f) => f.name)).toEqual(['Region', 'Zeitraum', 'Menge'])
    expect(saved[2]).toMatchObject({
      filterType: 'filter_range',
      targets: [{ column: { name: 'quantity' } }],
      controlValues: { enableEmptyFilter: true },
    })
    // the new filter is shown in the filter bar
    await expect.element(page.getByTestId(`qd-native-filter-${saved[2]!.id}`)).toBeVisible()
    await userEvent.keyboard('{Escape}')
  })
})
