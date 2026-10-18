import { attachStep, expect, test } from './fixtures'

test.describe('Language and theme', () => {
  test('E-17: DE ↔ EN switch translates library and Quasar texts; dark mode', async ({
    page,
  }, testInfo) => {
    await page.goto('/dashboards/sales-overview')
    await expect(page.getByTestId('qd-viz-bar')).toBeVisible()
    await expect(page.getByTestId('qd-filter-apply')).toContainText('Filter anwenden')
    await expect(page.getByTestId('demo-nav-explore')).toContainText('Chart-Builder')
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')

    await page.getByTestId('demo-lang-en').click()
    await expect(page.getByTestId('qd-filter-apply')).toContainText('Apply filters')
    await expect(page.getByTestId('demo-nav-explore')).toContainText('Chart builder')
    await expect(page.getByTestId('qd-refresh-interval')).toHaveAttribute(
      'aria-label',
      'Auto refresh',
    )
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page).toHaveScreenshot('dashboard-en.png', {
      mask: [page.getByTestId('qd-last-refreshed')],
    })

    await page.getByTestId('demo-dark-toggle').click()
    await expect(page.locator('body')).toHaveClass(/body--dark/)
    await expect(page).toHaveScreenshot('dashboard-en-dark.png', {
      mask: [page.getByTestId('qd-last-refreshed')],
    })
    await attachStep(page, testInfo, 'english dark')

    // Quasar's language pack follows the locale (table pagination "1–4 of 4")
    await page.goto('/datasets')
    await expect(page.getByTestId('qd-dataset-table')).toContainText(/\d+–\d+ of \d+/)
    await expect(page.getByTestId('qd-dataset-table')).toContainText('Rows per page')

    // the language choice survives a reload
    await page.reload()
    await expect(page.getByTestId('demo-nav-explore')).toContainText('Chart builder')
    await page.getByTestId('demo-lang-de').click()
    await expect(page.getByTestId('qd-dataset-table')).toContainText(/\d+–\d+ von \d+/)
    await expect(page.getByTestId('qd-dataset-table')).toContainText('Zeilen pro Seite')
    await attachStep(page, testInfo, 'back to german')
  })
})
