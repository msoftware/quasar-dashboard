/**
 * Stands for the REST client the app has already (often an axios instance with interceptors):
 * what every request of this app to its backend carries.
 *
 * - `credentials: 'same-origin'`: the session cookie of the login travels with the request.
 * - `X-Requested-With`: the backend refuses writes of a session without this header (CSRF).
 */
export function appFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('X-Requested-With', 'XMLHttpRequest')
  return fetch(input, { ...init, headers, credentials: 'same-origin' })
}

/**
 * The `fetch` of the dashboard library. The library has its own client and does not use the one
 * of the app, so the login has to be handed over here: it sends `credentials: 'omit'` by default,
 * `appFetch` replaces that.
 *
 * The response goes back unchanged (the library turns it into its own errors). A 401 only tells
 * the app that the session is gone.
 */
export function createDashboardFetch(onUnauthorized: () => void): typeof fetch {
  return async (input, init) => {
    const response = await appFetch(input, init)
    if (response.status === 401) onUnauthorized()
    return response
  }
}

/** `GET /api/orders` of the app's own API. */
export async function fetchOrderLineCount(): Promise<number> {
  const response = await appFetch('/api/orders')
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return ((await response.json()) as { orderLines: number }).orderLines
}
