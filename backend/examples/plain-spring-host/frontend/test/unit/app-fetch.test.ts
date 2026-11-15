import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { appFetch, createDashboardFetch, fetchOrderLineCount } from '@/api/app-fetch'

/** The requests the app sent, as `fetch` received them. */
let calls: Array<{ input: RequestInfo | URL; init: RequestInit }>
let respond: () => Response

beforeEach(() => {
  calls = []
  respond = () => new Response('{}', { status: 200 })
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ input, init })
    return Promise.resolve(respond())
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const headersOf = (index = 0) => new Headers(calls[index]?.init.headers)

describe('appFetch', () => {
  test('sends the session cookie and the CSRF header', async () => {
    await appFetch('/api/orders')
    expect(calls[0]?.input).toBe('/api/orders')
    expect(calls[0]?.init.credentials).toBe('same-origin')
    expect(headersOf().get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  test('keeps method, body and the headers of the caller', async () => {
    await appFetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"a":1}',
    })
    expect(calls[0]?.init.method).toBe('POST')
    expect(calls[0]?.init.body).toBe('{"a":1}')
    expect(headersOf().get('Content-Type')).toBe('application/json')
    expect(headersOf().get('X-Requested-With')).toBe('XMLHttpRequest')
  })

  test("replaces credentials: 'omit', which the dashboard library sends", async () => {
    await appFetch('/api/bi/v1/dataset/', {
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    })
    expect(calls[0]?.init.credentials).toBe('same-origin')
    expect(headersOf().get('Accept')).toBe('application/json')
  })
})

describe('createDashboardFetch', () => {
  test('hands the response back unchanged', async () => {
    const response = new Response('{"result":[]}', { status: 200 })
    respond = () => response
    const onUnauthorized = vi.fn()
    const result = await createDashboardFetch(onUnauthorized)('/api/bi/v1/dataset/', {
      credentials: 'omit',
    })
    expect(result).toBe(response)
    expect(calls[0]?.init.credentials).toBe('same-origin')
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  test('reports a 401 and still returns the response', async () => {
    respond = () => new Response('{"message":"Not logged in"}', { status: 401 })
    const onUnauthorized = vi.fn()
    const result = await createDashboardFetch(onUnauthorized)('/api/bi/v1/dataset/')
    expect(result.status).toBe(401)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  test('a 403 or 500 is no ended session', async () => {
    const onUnauthorized = vi.fn()
    for (const status of [403, 404, 422, 500]) {
      respond = () => new Response('{}', { status })
      expect((await createDashboardFetch(onUnauthorized)('/api/bi/v1/chart/1')).status).toBe(status)
    }
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  test('network errors reach the library', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(createDashboardFetch(vi.fn())('/api/bi/v1/dataset/')).rejects.toThrow(
      'Failed to fetch',
    )
  })
})

describe('fetchOrderLineCount', () => {
  test('reads the count of the app API', async () => {
    respond = () => new Response('{"api":"orders","orderLines":7}', { status: 200 })
    expect(await fetchOrderLineCount()).toBe(7)
    expect(calls[0]?.input).toBe('/api/orders')
  })

  test('fails for an error response', async () => {
    respond = () => new Response('{"message":"Not logged in"}', { status: 401 })
    await expect(fetchOrderLineCount()).rejects.toThrow('HTTP 401')
  })
})
