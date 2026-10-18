import { attachStep, captureChartData, expect, test } from './fixtures'

interface Body {
  queries: Array<{
    columns: string[]
    filters: Array<{ col: string; op: string; val?: unknown }>
    time_range?: string
  }>
}

const isPie = (b: Body) => JSON.stringify(b.queries[0]?.columns) === '["product_line"]'
const isBar = (b: Body) => JSON.stringify(b.queries[0]?.columns) === '["region"]'

test.describe('Native filters', () => {
  test('E-11: select + time filter are applied, badge counts them, scope exclusion works', async ({
    page,
    db,
  }, testInfo) => {
    const bodies = captureChartData(page) as unknown as Body[]
    await page.goto('/dashboards/sales-overview')
    await expect(page.getByTestId('qd-viz-bar')).toBeVisible()

    // exclude the pie chart from the Region filter scope (edit mode → manage filters)
    await page.getByTestId('qd-dashboard-edit').click()
    await page.getByTestId('qd-dashboard-manage-filters').click()
    await page.getByTestId('qd-filter-config-item-0').click()
    await page
      .getByTestId('qd-filter-config-scope')
      .getByRole('checkbox', { name: 'Revenue Share by Product Line' })
      .click()
    await page.getByTestId('qd-filter-config-save').click()
    await expect(page.getByTestId('qd-filter-config')).toBeHidden()
    expect(
      db.dashboards.get(1)!.json_metadata.native_filter_configuration[0]!.scope.excluded,
    ).toEqual([3])
    await page.getByTestId('qd-dashboard-discard').click()

    // select filter
    await page.getByTestId('qd-native-filter-input-NATIVE_FILTER-region').click()
    await page.getByRole('option', { name: 'EMEA' }).click()
    await page.getByRole('option', { name: 'APAC' }).click()
    await page.keyboard.press('Escape')
    // time filter
    await page
      .getByTestId('qd-native-filter-NATIVE_FILTER-time')
      .getByTestId('qd-time-range')
      .click()
    await page.getByTestId('qd-time-range-mode-last').click()
    await page.getByRole('radio', { name: 'Letztes Quartal' }).click()
    await page.getByTestId('qd-time-range-apply').click()
    await expect(page.getByTestId('qd-filter-pending')).toBeVisible()

    const before = bodies.length
    await page.getByTestId('qd-filter-apply').click()
    const barBadge = page.getByTestId('qd-item-chart-1').getByTestId('qd-filter-indicator-count')
    await expect(barBadge).toHaveText('2')
    await expect(
      page.getByTestId('qd-item-chart-3').getByTestId('qd-filter-indicator-count'),
    ).toHaveText('1')
    await expect.poll(() => bodies.slice(before).filter(isBar).length).toBeGreaterThan(0)

    const bar = bodies.slice(before).filter(isBar).at(-1)!
    expect(bar.queries[0]!.filters).toEqual([
      { col: 'region', op: 'IN', val: ['EMEA', 'APAC'], isExtra: true },
    ])
    expect(bar.queries[0]!.time_range).toBe('Last quarter')
    const pie = bodies.slice(before).filter(isPie).at(-1)!
    expect(pie.queries[0]!.filters).toEqual([])
    expect(pie.queries[0]!.time_range).toBe('Last quarter')
    await attachStep(page, testInfo, 'filters applied')

    // URL state (FR-NF-5): reload keeps the applied filters
    await expect(page).toHaveURL(/native_filters=/)
    await page.reload()
    await expect(
      page.getByTestId('qd-item-chart-1').getByTestId('qd-filter-indicator-count'),
    ).toHaveText('2')
  })

  test('E-12: dependent filter (Region → Land) restricts the values of the child', async ({
    page,
    db,
  }, testInfo) => {
    await page.goto('/dashboards/sales-overview?edit=1')
    await page.getByTestId('qd-dashboard-manage-filters').click()
    await page.getByTestId('qd-filter-config-add').click()
    await page.getByTestId('qd-filter-config-name').fill('Land')
    await page.getByTestId('qd-filter-config-column').click()
    await page.getByRole('option', { name: 'country', exact: true }).click()
    await page.getByTestId('qd-filter-config-parent').click()
    await page.getByRole('option', { name: 'Region', exact: true }).click()
    await page.getByTestId('qd-filter-config-save').click()
    await expect(page.getByTestId('qd-filter-config')).toBeHidden()
    const saved = db.dashboards.get(1)!.json_metadata.native_filter_configuration
    expect(saved).toHaveLength(4)
    expect(saved[3]).toMatchObject({ name: 'Land', cascadeParentIds: ['NATIVE_FILTER-region'] })
    await page.getByTestId('qd-dashboard-discard').click()

    await page.getByTestId('qd-native-filter-input-NATIVE_FILTER-region').click()
    await page.getByRole('option', { name: 'AMER' }).click()
    await page.keyboard.press('Escape')
    const country = page.locator(`[data-testid="qd-native-filter-input-${saved[3]!.id}"]`)
    await country.click()
    await expect(page.getByRole('option')).toHaveCount(2)
    await expect(page.getByRole('option')).toHaveText(['Canada', 'United States'])
    await attachStep(page, testInfo, 'cascaded values')
  })
})
