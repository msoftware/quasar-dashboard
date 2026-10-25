import { attachStep, expect, test } from './fixtures'

test.describe('Unsaved changes', () => {
  test('E-18: chart builder asks before leaving with unsaved changes', async ({
    page,
    db,
  }, testInfo) => {
    await page.goto('/explore?chart=1')
    await expect(page.getByTestId('qd-explore-preview').getByTestId('qd-viz-bar')).toBeVisible()

    // leaving without changes needs no confirmation
    await page.getByTestId('demo-nav-charts').click()
    await expect(page).toHaveURL(/\/charts$/)
    await page.goBack()
    await expect(page.getByTestId('qd-viz-gallery')).toBeVisible()

    await page.getByTestId('qd-viz-gallery').getByTestId('qd-viz-line').click()
    await page.getByTestId('demo-nav-charts').click()
    await expect(page.getByTestId('qd-leave-cancel')).toBeVisible()
    await attachStep(page, testInfo, 'leave dialog (builder)')
    await page.getByTestId('qd-leave-cancel').click()
    await expect(page).toHaveURL(/\/explore/)
    await expect(page.getByTestId('qd-viz-gallery')).toBeVisible()

    await page.getByTestId('demo-nav-charts').click()
    await page.getByTestId('qd-leave-confirm').click()
    await expect(page).toHaveURL(/\/charts$/)
    expect(db.charts.get(1)!.viz_type).toBe('bar')
  })

  test('E-18: dashboard edit mode asks before leaving with unsaved changes', async ({
    page,
    db,
  }, testInfo) => {
    await page.goto('/dashboards/web-traffic?edit=1')
    await expect(page.getByTestId('qd-elements-panel')).toBeVisible()
    await page.getByTestId('qd-elements-tab-layout').click()
    await page.getByTestId('qd-element-markdown').click()
    await expect(page.locator('.qd-dashboard-grid [data-item-id]')).toHaveCount(3)

    await page.getByTestId('demo-nav-dashboards').click()
    await expect(page.getByTestId('qd-leave-cancel')).toBeVisible()
    await attachStep(page, testInfo, 'leave dialog (dashboard)')
    await page.getByTestId('qd-leave-cancel').click()
    await expect(page).toHaveURL(/\/dashboards\/web-traffic/)
    await expect(page.locator('.qd-dashboard-grid [data-item-id]')).toHaveCount(3)

    await page.getByTestId('demo-nav-dashboards').click()
    await page.getByTestId('qd-leave-confirm').click()
    await expect(page).toHaveURL(/\/dashboards$/)
    expect(db.dashboards.get(2)!.position_json.items).toHaveLength(2)
  })

  test('applying a filter while editing writes the URL without asking', async ({ page }) => {
    await page.goto('/dashboards/sales-overview?edit=1')
    await expect(page.getByTestId('qd-elements-panel')).toBeVisible()
    await page.getByTestId('qd-elements-tab-layout').click()
    await page.getByTestId('qd-element-markdown').click()

    await page.getByTestId('qd-native-filter-input-NATIVE_FILTER-region').click()
    await page.getByRole('option', { name: 'EMEA' }).click()
    await page.keyboard.press('Escape')
    await page.getByTestId('qd-filter-apply').click()
    await expect(page).toHaveURL(/native_filters=.*EMEA/)
    await expect(page.getByTestId('qd-leave-cancel')).toBeHidden()
    await expect(page.getByTestId('qd-elements-panel')).toBeVisible()

    // really leaving still asks
    await page.getByTestId('demo-nav-dashboards').click()
    await expect(page.getByTestId('qd-leave-cancel')).toBeVisible()
    await page.getByTestId('qd-leave-cancel').click()
  })
})
