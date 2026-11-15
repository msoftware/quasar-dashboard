import { expect, loginWithForm, openAs, test } from './fixtures'

test.describe('Login of the app', () => {
  test('visitors land on the login and return to the page they wanted', async ({ page }) => {
    await page.goto('/#/bi/reports')
    await expect(page).toHaveURL(/#\/login\?redirect=\/bi\/reports$/)
    await expect(page.getByTestId('app-login-form')).toBeVisible()

    await loginWithForm(page, 'viewer')
    await expect(page).toHaveURL(/#\/bi\/reports$/)
    await expect(page.getByTestId('app-user')).toHaveText('viewer')
  })

  test('a wrong password is refused with a message', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/#\/login/)
    await loginWithForm(page, 'viewer', 'wrong')
    await expect(page.getByTestId('app-login-error')).toHaveText(
      'Benutzername oder Passwort ist falsch.',
    )
    await expect(page).toHaveURL(/#\/login/)
    expect((await page.request.get('/api/session')).status()).toBe(401)

    // the form still works afterwards
    await loginWithForm(page, 'viewer')
    await expect(page.getByTestId('app-user')).toHaveText('viewer')
  })

  test('the session cookie is not readable by scripts', async ({ page, context }) => {
    await openAs(page, 'viewer')
    const session = (await context.cookies()).find((c) => c.name === 'JSESSIONID')
    expect(session?.httpOnly).toBe(true)
    expect(session?.sameSite).toBe('Strict')
    expect(await page.evaluate(() => document.cookie)).not.toContain('JSESSIONID')
  })

  test('the login survives a reload', async ({ page }) => {
    await openAs(page, 'editor', '/bi/datasets')
    await expect(page.getByTestId('qd-dataset-browser')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('app-user')).toHaveText('editor')
    await expect(page).toHaveURL(/#\/bi\/datasets$/)
    await expect(page.getByTestId('qd-dataset-browser')).toBeVisible()
  })

  test('logout ends the session in the app and on the server', async ({ page }) => {
    await openAs(page, 'viewer')
    await page.getByTestId('app-logout').click()
    await expect(page).toHaveURL(/#\/login$/)
    expect((await page.request.get('/api/session')).status()).toBe(401)

    // no way back without a new login
    await page.goto('/#/bi/reports')
    await expect(page).toHaveURL(/#\/login\?redirect=\/bi\/reports$/)
  })

  test('who is logged in does not see the login page again', async ({ page }) => {
    await openAs(page, 'viewer')
    await page.goto('/#/login')
    await expect(page).toHaveURL(/#\/$/)
    await expect(page.getByTestId('app-user')).toHaveText('viewer')
  })

  test('the redirect after the login stays inside the app', async ({ page }) => {
    await page.goto('/#/login?redirect=//evil.example/x')
    await loginWithForm(page, 'viewer')
    await expect(page).toHaveURL(/#\/$/)
    expect(new URL(page.url()).host).toBe(new URL(test.info().project.use.baseURL ?? '').host)
  })

  test('unknown routes show the 404 page', async ({ page }) => {
    await page.goto('/#/does/not/exist')
    await expect(page.getByTestId('app-not-found')).toBeVisible()
  })
})
