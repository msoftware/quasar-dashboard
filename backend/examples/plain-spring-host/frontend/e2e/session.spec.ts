import { expect, loginWithForm, openAs, test } from './fixtures'
import { createSalesDashboard } from './seed'

const CSRF = { 'X-Requested-With': 'XMLHttpRequest' }

test.describe('A session that ends on the server', () => {
  test('the dashboard sends the user to the login and back to where they were', async ({
    page,
    api,
  }) => {
    const { total } = await createSalesDashboard(api)
    await openAs(page, 'viewer', '/bi/dashboards/vertrieb')
    const value = page.getByTestId(`qd-item-chart-${total}`).getByTestId('qd-big-number-value')
    await expect(value).toHaveText(/^3[.,]315[.,]00$/)

    // the session ends on the server (timeout, logout in another tab); the app does not know yet
    expect((await page.request.delete('/api/session', { headers: CSRF })).status()).toBe(204)
    await expect(page.getByTestId('app-user')).toHaveText('viewer')

    // the next request of the dashboard gets a 401
    await page.getByTestId('qd-dashboard-menu').click()
    await page.getByTestId('qd-dashboard-reload-all').click()
    await expect(page).toHaveURL(/#\/login\?redirect=\/bi\/dashboards\/vertrieb/)
    await expect(page.locator('.q-notification')).toContainText('Die Sitzung ist abgelaufen')

    await loginWithForm(page, 'viewer')
    await expect(page).toHaveURL(/#\/bi\/dashboards\/vertrieb/)
    await expect(value).toHaveText(/^3[.,]315[.,]00$/)
  })

  test('a reload after the session ended starts at the login', async ({ page }) => {
    await openAs(page, 'editor', '/bi/charts')
    expect((await page.request.delete('/api/session', { headers: CSRF })).status()).toBe(204)
    await page.reload()
    await expect(page).toHaveURL(/#\/login\?redirect=\/bi\/charts$/)
  })

  test('an explicit logout shows no "session expired" message', async ({ page }) => {
    await openAs(page, 'viewer')
    await page.getByTestId('app-logout').click()
    await expect(page).toHaveURL(/#\/login$/)
    await expect(page.locator('.q-notification')).toHaveCount(0)
  })
})
