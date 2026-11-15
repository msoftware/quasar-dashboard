import { API, expect, openAs, test } from './fixtures'

test.describe('Charts inside an existing page', () => {
  test('the orders page shows the data of the app API and two embedded charts', async ({
    page,
  }) => {
    await openAs(page, 'viewer')
    // as before: the app's own API
    await expect(page.getByTestId('app-orders-count')).toHaveText('7')

    // new: a big number and a bar chart of the dashboard library, without a saved chart
    const total = page.getByTestId('app-orders-revenue-total')
    await expect(total.getByTestId('qd-viz-big_number')).toBeVisible()
    await expect(total).toContainText('Nettoumsatz')
    // the seven live demo orders: 1900 + 930 + 485
    await expect(total.getByTestId('qd-big-number-value')).toHaveText(/^3[.,]315[.,]00$/)

    const byRegion = page.getByTestId('app-orders-revenue-by-region')
    await expect(byRegion.getByTestId('qd-viz-bar')).toBeVisible()
    await expect(byRegion).toContainText('Nettoumsatz je Region')
    // rendered on a canvas; its description for screen readers names the chart
    await expect(byRegion.getByRole('figure')).toHaveAttribute(
      'aria-label',
      /Nettoumsatz je Region/,
    )
  })

  test('the embedded charts query the dashboard API with the login of the app', async ({
    page,
  }) => {
    const queries: Array<{
      headers: Record<string, string>
      body: { queries: Array<{ metrics: unknown[] }> }
    }> = []
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith(`${API}/chart/data`)) {
        queries.push({
          headers: r.headers(),
          body: r.postDataJSON() as { queries: Array<{ metrics: unknown[] }> },
        })
      }
    })
    const answers = page.waitForResponse(
      (r) => r.url().endsWith(`${API}/chart/data`) && r.status() === 200,
    )
    await openAs(page, 'viewer')
    await answers
    await expect(page.getByTestId('qd-viz-bar')).toBeVisible()

    expect(queries).toHaveLength(2)
    for (const query of queries) {
      expect(query.headers['x-requested-with']).toBe('XMLHttpRequest')
      expect(query.headers['authorization']).toBeUndefined()
      expect(query.body.queries[0]?.metrics).toEqual(['revenue'])
    }
  })

  test('the number of the embedded chart is the number of the API', async ({ page, api }) => {
    const response = await api.post(`${API}/chart/data`, {
      data: {
        datasource: { id: 1, type: 'table' },
        queries: [{ columns: [], metrics: ['revenue', 'order_lines'] }],
        result_format: 'json',
        result_type: 'full',
      },
    })
    const row = (
      (await response.json()) as { result: Array<{ data: Array<Record<string, number>> }> }
    ).result[0]?.data[0]
    expect(row).toEqual({ revenue: 3315, order_lines: 7 })

    await openAs(page, 'viewer')
    // the app API counts the same order lines the reporting table has
    await expect(page.getByTestId('app-orders-count')).toHaveText(String(row?.order_lines))
  })
})
