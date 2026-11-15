import { test as base, expect, request, type APIRequestContext, type Page } from '@playwright/test'

/** The dashboard API of the backend: servlet mapping `/api/bi/*` + `quasar-dashboard.api-prefix=/v1`. */
export const API = '/api/bi/v1'

/** The demo users of the backend (`AppLogin`), password = name. */
export type User = 'viewer' | 'editor' | 'clerk'

interface Fixtures {
  /**
   * The dashboard API as an editor (HTTP Basic, like a script). Every test starts without charts
   * and dashboards and creates what it needs through this.
   */
  api: APIRequestContext
}

export const test = base.extend<Fixtures>({
  api: [
    async ({ baseURL }, use) => {
      const api = await request.newContext({
        ...(baseURL !== undefined && { baseURL }),
        httpCredentials: { username: 'editor', password: 'editor', send: 'always' },
      })
      await removeAll(api, 'dashboard')
      await removeAll(api, 'chart')
      await use(api)
      await api.dispose()
    },
    { auto: true },
  ],
})

export { expect }

async function removeAll(api: APIRequestContext, resource: 'dashboard' | 'chart'): Promise<void> {
  const q = encodeURIComponent(JSON.stringify({ page_size: 100 }))
  const list = (await (await api.get(`${API}/${resource}/?q=${q}`)).json()) as { ids: number[] }
  for (const id of list.ids) {
    const response = await api.delete(`${API}/${resource}/${id}`)
    expect(response.status(), `delete ${resource} ${id}`).toBe(200)
  }
}

/** Logs in through the login page, as a user does. */
export async function loginWithForm(page: Page, user: string, password = user): Promise<void> {
  await page.getByTestId('app-login-username').fill(user)
  await page.getByTestId('app-login-password').fill(password)
  await page.getByTestId('app-login-submit').click()
}

/** Opens the app as `user` at `path` (hash route, e.g. `/bi/reports`); the login itself is not the subject. */
export async function openAs(page: Page, user: User, path = '/'): Promise<void> {
  const response = await page.request.post('/api/session', {
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
    data: { username: user, password: user },
  })
  expect(response.status(), `login of ${user}`).toBe(200)
  await page.goto(`/#${path}`)
  await expect(page.getByTestId('app-user')).toHaveText(user)
}
