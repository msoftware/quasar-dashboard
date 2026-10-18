import { attachStep, expect, test } from './fixtures'

test.describe('Datasets', () => {
  test('E-01: search dataset → preview → filter → row count changes', async ({
    page,
  }, testInfo) => {
    await page.goto('/datasets')
    await expect(page.getByTestId('qd-dataset-table')).toBeVisible()
    await page.getByTestId('qd-dataset-search').fill('sal')
    await expect(page.getByTestId('qd-dataset-link')).toHaveCount(1)
    await attachStep(page, testInfo, 'search')

    await page.getByTestId('qd-dataset-link').click()
    await expect(page).toHaveURL(/\/datasets\/1$/)
    const rowcount = page.getByTestId('qd-preview-rowcount')
    await expect(rowcount).toHaveText('5.000 Zeilen')
    await expect(page.getByTestId('qd-column-item')).toHaveCount(10)
    await attachStep(page, testInfo, 'preview')

    await page.getByTestId('qd-filter-add').click()
    await page.getByTestId('qd-filter-column').click()
    await page.getByRole('option', { name: /region$/ }).click()
    await page.getByTestId('qd-filter-operator').click()
    await page.getByRole('option', { name: /^== ·/ }).click()
    await page.getByTestId('qd-filter-value').fill('EMEA')
    await page.getByTestId('qd-filter-save').click()
    await expect(page.getByTestId('qd-filter-chip')).toContainText('region gleich EMEA')
    await expect(rowcount).not.toHaveText('5.000 Zeilen')
    const count = Number((await rowcount.textContent())?.replace(/\D/g, ''))
    expect(count).toBeGreaterThan(1000)
    expect(count).toBeLessThan(5000)
    await attachStep(page, testInfo, 'filtered')
  })
})
