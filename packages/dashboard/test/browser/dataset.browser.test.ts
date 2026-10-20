import { describe } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { http, HttpResponse, delay } from 'msw'
import type { SetupWorker } from 'msw/browser'
import { serverError } from '@jentsch/mock-backend/scenarios'
import QdDatasetBrowser from '../../src/components/dataset/QdDatasetBrowser.vue'
import QdDatasetPreview from '../../src/components/dataset/QdDatasetPreview.vue'
import type { QueryContext } from '../../src/types'
import { expect, test } from './fixtures'

function recordRequests(worker: SetupWorker) {
  const urls: string[] = []
  const bodies: QueryContext[] = []
  worker.events.on('request:start', ({ request }) => {
    urls.push(request.url)
    if (request.method === 'POST' && request.url.endsWith('/chart/data')) {
      void request
        .clone()
        .json()
        .then((b) => bodies.push(b as QueryContext))
    }
  })
  return { urls, bodies }
}

describe('QdDatasetBrowser (C-19)', () => {
  test('lists datasets and searches with ct on table_name', async ({ worker }) => {
    const { urls } = recordRequests(worker)
    const screen = await render(QdDatasetBrowser)
    await expect.element(screen.getByTestId('qd-dataset-table')).toBeVisible()
    await expect.element(screen.getByText('web_traffic')).toBeVisible()
    await userEvent.fill(screen.getByTestId('qd-dataset-search'), 'sal')
    await expect.element(screen.getByText('web_traffic')).not.toBeInTheDocument()
    await expect.element(screen.getByText('sales', { exact: true })).toBeVisible()
    const last = new URL(urls.filter((u) => u.includes('/api/v1/dataset/')).at(-1)!)
    expect(JSON.parse(last.searchParams.get('q')!)).toEqual({
      filters: [{ col: 'table_name', opr: 'ct', value: 'sal' }],
      order_column: 'table_name',
      order_direction: 'asc',
      page: 0,
      page_size: 25,
    })
    worker.events.removeAllListeners()
  })

  test('emits select and create-chart', async () => {
    const screen = await render(QdDatasetBrowser)
    await screen.getByText('employees').click()
    await screen.getByTestId('qd-dataset-create-chart').first().click()
    expect(screen.emitted('select')?.[0]).toEqual([3])
    expect(screen.emitted('create-chart')?.[0]).toEqual([3])
  })

  test('shows a skeleton while loading (FR-GEN-1)', async ({ worker }) => {
    worker.use(
      http.get('*/api/v1/dataset/', async () => {
        await delay(500)
        return HttpResponse.json({ count: 0, ids: [], result: [] })
      }),
    )
    const screen = await render(QdDatasetBrowser)
    await expect.element(screen.getByTestId('qd-loading')).toBeVisible()
    await expect.element(screen.getByTestId('qd-empty-state')).toBeVisible()
  })

  test('shows an error banner with retry', async ({ worker }) => {
    worker.use(serverError('/api/v1/dataset/', { once: true }))
    const screen = await render(QdDatasetBrowser)
    await expect.element(screen.getByTestId('qd-list-error')).toBeVisible()
    await page.getByRole('button', { name: 'Erneut versuchen' }).click()
    await expect.element(screen.getByText('web_traffic')).toBeVisible()
  })
})

describe('QdDatasetPreview (C-20)', () => {
  test('shows columns, metrics and paged sample data', async ({ worker }) => {
    const { bodies } = recordRequests(worker)
    const screen = await render(QdDatasetPreview, { props: { datasetId: 1 } })
    await expect.element(screen.getByTestId('qd-dataset-title')).toHaveTextContent('sales')
    await expect
      .element(screen.getByTestId('qd-preview-rowcount'))
      .toHaveTextContent('5.000 Zeilen')
    expect(screen.getByTestId('qd-column-item').elements()).toHaveLength(10)
    const first = bodies.at(-1)!
    expect(first.result_type).toBe('samples')
    expect(first.queries[0]).toMatchObject({ metrics: null, row_limit: 100, row_offset: 0 })
    expect(first.queries[0]?.columns).toHaveLength(10)

    await page.getByRole('button', { name: /next page|nächste seite/i }).click()
    await expect.poll(() => bodies.at(-1)?.queries[0]?.row_offset).toBe(100)

    await screen.getByTestId('qd-preview-tab-metrics').click()
    await expect.element(screen.getByText('SUM(revenue)')).toBeVisible()
    worker.events.removeAllListeners()
  })

  test('an ad-hoc filter region == EMEA reduces the rowcount (FR-DS-3)', async () => {
    const screen = await render(QdDatasetPreview, { props: { datasetId: 1 } })
    await expect
      .element(screen.getByTestId('qd-preview-rowcount'))
      .toHaveTextContent('5.000 Zeilen')
    await screen.getByTestId('qd-filter-add').click()
    await page.getByTestId('qd-filter-column').click()
    await page.getByRole('option', { name: /region$/ }).click()
    await page.getByTestId('qd-filter-operator').click()
    await page.getByRole('option', { name: /^== ·/ }).click()
    await userEvent.fill(page.getByTestId('qd-filter-value'), 'EMEA')
    await page.getByTestId('qd-filter-save').click()
    await expect
      .poll(() => screen.getByTestId('qd-filter-chip').element().textContent)
      .toContain('region gleich EMEA')
    await expect
      .element(screen.getByTestId('qd-preview-rowcount'))
      .not.toHaveTextContent('5.000 Zeilen')
    const text = screen.getByTestId('qd-preview-rowcount').element().textContent ?? ''
    const count = Number(text.replace(/\D/g, ''))
    expect(count).toBeGreaterThan(1000)
    expect(count).toBeLessThan(5000)
  })
})
