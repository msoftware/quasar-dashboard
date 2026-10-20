import { describe, expect, it, vi } from 'vitest'
import { http, HttpResponse, delay } from 'msw'
import { networkError, serverError } from '@jentsch/mock-backend/scenarios'
import {
  ApiError,
  createApiClient,
  createDashboardApi,
  encodeQuery,
  filenameFromContentDisposition,
  isAbortError,
  messageFromBody,
} from '../../src/api'
import { server } from '../setup/node'
import { BASE_URL } from './helpers'

const api = () => createDashboardApi(createApiClient({ baseUrl: BASE_URL }))

describe('query encoding (U-21)', () => {
  it('encodes list queries as URL encoded JSON in q', () => {
    const q = {
      filters: [{ col: 'table_name', opr: 'ct' as const, value: 'sal' }],
      page: 0,
      page_size: 25,
    }
    expect(encodeQuery(q)).toBe(`?q=${encodeURIComponent(JSON.stringify(q))}`)
    expect(decodeURIComponent(encodeQuery(q).slice(3))).toBe(
      '{"filters":[{"col":"table_name","opr":"ct","value":"sal"}],"page":0,"page_size":25}',
    )
  })

  it('encodes plain params individually and skips empty values', () => {
    expect(encodeQuery({ search: 'a b', limit: 10, empty: '', none: undefined })).toBe(
      '?search=a%20b&limit=10',
    )
    expect(encodeQuery({})).toBe('')
    expect(encodeQuery()).toBe('')
  })

  it('sends q on the wire and never uses cookies/auth', async () => {
    const seen: { url?: string; credentials?: string | undefined; auth?: string | null } = {}
    const fetchSpy = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      seen.url = String(input)
      seen.credentials = init?.credentials
      seen.auth = new Headers(init?.headers).get('Authorization')
      return Promise.resolve(HttpResponse.json({ count: 0, ids: [], result: [] }))
    })
    const client = createDashboardApi(
      createApiClient({
        baseUrl: 'https://x.test/',
        fetch: fetchSpy,
        headers: { 'X-Tenant': 'a' },
      }),
    )
    await client.datasets.list({ filters: [{ col: 'table_name', opr: 'ct', value: 'sal' }] })
    expect(seen.url).toBe(
      'https://x.test/api/v1/dataset/?q=%7B%22filters%22%3A%5B%7B%22col%22%3A%22table_name%22%2C%22opr%22%3A%22ct%22%2C%22value%22%3A%22sal%22%7D%5D%7D',
    )
    expect(seen.credentials).toBe('omit')
    expect(seen.auth).toBeNull()
    const headers = new Headers(fetchSpy.mock.calls[0]?.[1]?.headers)
    expect(headers.get('X-Tenant')).toBe('a')
  })

  it('works against the mock backend', async () => {
    const res = await api().datasets.list({
      filters: [{ col: 'table_name', opr: 'ct', value: 'sal' }],
    })
    expect(res.result.map((d) => d.table_name)).toEqual(['sales'])
  })
})

describe('error normalization (U-22)', () => {
  it('normalizes 404/409/422/500 into ApiError with status and body', async () => {
    const a = api()
    await expect(a.charts.get(999)).rejects.toMatchObject({
      status: 404,
      kind: 'http',
      message: 'Chart not found',
    })
    const conflict = await a.dashboards
      .create({ dashboard_title: 'x', slug: 'sales-overview' })
      .catch((e: unknown) => e)
    expect(conflict).toBeInstanceOf(ApiError)
    expect((conflict as ApiError).status).toBe(409)
    expect((conflict as ApiError).fieldErrors).toEqual({ slug: ['Slug already exists.'] })
    const invalid = await a.chartData
      .query({
        datasource: { id: 1, type: 'table' },
        queries: [{ columns: ['nope'], metrics: [], filters: [] }],
        result_format: 'json',
        result_type: 'full',
      })
      .catch((e: unknown) => e as ApiError)
    expect(invalid).toMatchObject({ status: 422 })
    expect((invalid as ApiError).body?.errors?.[0]?.error_type).toBe('INVALID_COLUMN_ERROR')
    server.use(serverError('/api/v1/chart/1'))
    await expect(a.charts.get(1)).rejects.toMatchObject({
      status: 500,
      message: 'Internal server error',
    })
  })

  it('classifies network errors and non-JSON bodies', async () => {
    server.use(networkError('/api/v1/chart/1'))
    await expect(api().charts.get(1)).rejects.toMatchObject({ status: 0, kind: 'network' })
    server.use(http.get('*/api/v1/chart/2', () => new HttpResponse('boom', { status: 502 })))
    await expect(api().charts.get(2)).rejects.toMatchObject({ status: 502, message: 'boom' })
  })

  it('builds readable messages from field errors', () => {
    expect(messageFromBody({ message: { slice_name: ['too long'], x: ['a', 'b'] } }, 'f')).toBe(
      'slice_name: too long; x: a, b',
    )
    expect(
      messageFromBody(
        { message: '', errors: [{ message: 'e', error_type: 't', level: 'error' }] },
        'f',
      ),
    ).toBe('e')
    expect(messageFromBody(null, 'fallback')).toBe('fallback')
  })
})

describe('timeout and abort (U-23, U-24)', () => {
  it('times out with kind "timeout" (U-23)', async () => {
    server.use(
      http.get('*/api/v1/dataset/1', async () => {
        await delay(200)
        return HttpResponse.json({})
      }),
    )
    const client = createDashboardApi(createApiClient({ baseUrl: BASE_URL, requestTimeoutMs: 20 }))
    await expect(client.datasets.get(1)).rejects.toMatchObject({ status: 0, kind: 'timeout' })
  })

  it('aborts via AbortSignal with kind "abort" (U-24)', async () => {
    server.use(
      http.get('*/api/v1/dataset/1', async () => {
        await delay(200)
        return HttpResponse.json({})
      }),
    )
    const controller = new AbortController()
    const promise = api().datasets.get(1, controller.signal)
    controller.abort()
    const err = await promise.catch((e: unknown) => e)
    expect(err).toMatchObject({ kind: 'abort' })
    expect(isAbortError(err)).toBe(true)
    expect(isAbortError(new DOMException('x', 'AbortError'))).toBe(true)
    expect(isAbortError(new Error('x'))).toBe(false)
  })
})

describe('CSV blob and file name (U-25)', () => {
  it('returns the CSV blob with the file name from Content-Disposition', async () => {
    const { blob, filename } = await api().chartData.csv({
      datasource: { id: 1, type: 'table' },
      queries: [
        { columns: ['region'], metrics: ['count'], filters: [], orderby: [['region', true]] },
      ],
      result_format: 'json',
      result_type: 'samples',
    })
    expect(filename).toBe('sales.csv')
    const text = await blob.text()
    expect(text.split('\r\n')[0]).toBe('region,count')
    expect(text.split('\r\n')[1]).toMatch(/^AMER,\d+$/)
  })

  it('parses Content-Disposition variants', () => {
    expect(filenameFromContentDisposition('attachment; filename="a b.csv"')).toBe('a b.csv')
    expect(filenameFromContentDisposition('attachment; filename=plain.csv')).toBe('plain.csv')
    expect(filenameFromContentDisposition("attachment; filename*=UTF-8''%C3%BCbersicht.csv")).toBe(
      'übersicht.csv',
    )
    expect(filenameFromContentDisposition(null)).toBeNull()
  })
})
