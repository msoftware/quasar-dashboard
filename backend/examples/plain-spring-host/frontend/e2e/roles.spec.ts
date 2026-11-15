import type { Page } from '@playwright/test'
import { API, expect, openAs, test } from './fixtures'
import { createSalesDashboard } from './seed'

const BI_NAV = ['reports', 'dashboards', 'charts', 'explore', 'datasets'] as const

async function visibleBiNav(page: Page): Promise<string[]> {
  const visible: string[] = []
  for (const name of BI_NAV) {
    if ((await page.getByTestId(`app-nav-${name}`).count()) > 0) visible.push(name)
  }
  return visible
}

/** A request from inside the page: with the session cookie of the browser, like the app's own. */
function fetchFromPage(
  page: Page,
  method: string,
  path: string,
  opts: { csrfHeader?: boolean; body?: unknown } = {},
): Promise<number> {
  return page.evaluate(
    async ({ method, path, csrfHeader, body }) => {
      const response = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: {
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...(csrfHeader && { 'X-Requested-With': 'XMLHttpRequest' }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      })
      return response.status
    },
    { method, path, csrfHeader: opts.csrfHeader ?? true, body: opts.body },
  )
}

test.describe('Roles: what the app offers', () => {
  test('a user without a dashboard role keeps the app as it was', async ({ page }) => {
    const dashboardRequests: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/bi/')) dashboardRequests.push(r.url())
    })
    await openAs(page, 'clerk')
    await expect(page.getByTestId('app-orders-count')).toHaveText('7')
    expect(await visibleBiNav(page)).toEqual([])
    await expect(page.getByTestId('app-orders-charts')).toHaveCount(0)

    await page.goto('/#/bi/reports')
    await expect(page.getByTestId('app-forbidden')).toBeVisible()
    await page.goto('/#/bi/explore')
    await expect(page.getByTestId('app-forbidden')).toBeVisible()
    // the app did not even ask the dashboard API
    expect(dashboardRequests).toEqual([])
  })

  test('readers get the reports, nothing that creates or changes', async ({ page }) => {
    await openAs(page, 'viewer')
    expect(await visibleBiNav(page)).toEqual(['reports'])
    for (const path of [
      '/bi/dashboards',
      '/bi/charts',
      '/bi/explore',
      '/bi/datasets',
      '/bi/datasets/1',
    ]) {
      await page.goto(`/#${path}`)
      await expect(page.getByTestId('app-forbidden'), path).toBeVisible()
    }
    await page.getByTestId('app-nav-reports').click()
    await expect(page).toHaveURL(/#\/bi\/reports$/)
  })

  test('editors get every dashboard page', async ({ page }) => {
    await openAs(page, 'editor')
    expect(await visibleBiNav(page)).toEqual([...BI_NAV])

    await page.getByTestId('app-nav-datasets').click()
    await expect(page.getByTestId('qd-dataset-link')).toHaveText(['order_facts'])
    await page.getByTestId('app-nav-charts').click()
    await expect(page.getByTestId('qd-chart-list')).toBeVisible()
    await page.getByTestId('app-nav-dashboards').click()
    await expect(page.getByTestId('qd-dashboard-list')).toBeVisible()
    await page.getByTestId('app-nav-explore').click()
    await expect(page.getByTestId('qd-chart-builder')).toBeVisible()
    await page.getByTestId('app-nav-reports').click()
    await expect(page.getByTestId('app-reports-empty')).toBeVisible()
  })
})

test.describe('Roles: what the backend enforces, whatever the app shows', () => {
  test('a reader cannot change anything with hand-made requests', async ({ page, api }) => {
    const { dashboard, table } = await createSalesDashboard(api)
    await openAs(page, 'viewer')

    expect(await fetchFromPage(page, 'GET', `${API}/dashboard/${dashboard}`)).toBe(200)
    expect(
      await fetchFromPage(page, 'POST', `${API}/dashboard/`, { body: { dashboard_title: 'x' } }),
    ).toBe(403)
    expect(
      await fetchFromPage(page, 'PUT', `${API}/dashboard/${dashboard}`, {
        body: { dashboard_title: 'x' },
      }),
    ).toBe(403)
    expect(await fetchFromPage(page, 'DELETE', `${API}/dashboard/${dashboard}`)).toBe(403)
    expect(await fetchFromPage(page, 'DELETE', `${API}/chart/${table}`)).toBe(403)

    // nothing changed
    const stored = (await (await api.get(`${API}/dashboard/${dashboard}`)).json()) as {
      result: { dashboard_title: string }
    }
    expect(stored.result.dashboard_title).toBe('Vertrieb')
  })

  test('a user without a dashboard role cannot read through the API either', async ({
    page,
    api,
  }) => {
    await createSalesDashboard(api)
    await openAs(page, 'clerk')
    expect(await fetchFromPage(page, 'GET', `${API}/dataset/`)).toBe(403)
    expect(await fetchFromPage(page, 'GET', `${API}/dashboard/vertrieb`)).toBe(403)
    expect(await fetchFromPage(page, 'GET', '/api/orders')).toBe(200)
  })

  test('writes of the session need the header a foreign page cannot send', async ({
    page,
    api,
  }) => {
    await openAs(page, 'editor')
    const body = { dashboard_title: 'CSRF' }
    expect(
      await fetchFromPage(page, 'POST', `${API}/dashboard/`, { body, csrfHeader: false }),
    ).toBe(403)
    const list = (await (await api.get(`${API}/dashboard/`)).json()) as { count: number }
    expect(list.count).toBe(0)
    expect(await fetchFromPage(page, 'POST', `${API}/dashboard/`, { body })).toBe(201)
  })
})
