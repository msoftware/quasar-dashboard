import { describe, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { serverError, slow } from '@jentsch/mock-backend/scenarios'
import QdChartList from '../../src/components/explore/QdChartList.vue'
import QdDashboardList from '../../src/components/dashboard/QdDashboardList.vue'
import { expect, test } from './fixtures'
import { settle, sized, textOf } from './helpers'

const rowCount = () => document.querySelectorAll('[data-testid="qd-chart-table"] tbody tr').length
const chartNames = () =>
  [...document.querySelectorAll('[data-testid="qd-chart-link"]')].map((a) =>
    (a.textContent ?? '').trim(),
  )

describe('QdChartList (FR-EX-11)', () => {
  test('lists charts, searches, filters by viz type and dataset', async () => {
    const onEdit = vi.fn()
    const onCreate = vi.fn()
    await render(sized(QdChartList, 1100, 760), {
      props: { onEdit, onCreate },
    })
    await expect.poll(rowCount).toBe(10)
    await settle()
    await expect(page.getByTestId('qd-test-frame')).toMatchScreenshot('chart-list')

    await page.getByTestId('qd-chart-search').fill('revenue')
    await expect.poll(() => chartNames().every((n) => /revenue/i.test(n))).toBe(true)
    await expect.poll(rowCount).toBeLessThan(10)
    await page.getByTestId('qd-chart-search').fill('')
    await expect.poll(rowCount).toBe(10)

    await page.getByTestId('qd-chart-viz-filter').click()
    await page.getByRole('option', { name: /Pie|Torte/ }).click()
    await expect.poll(chartNames).toEqual(['Revenue Share by Product Line'])
    // the clear icon of the select (the testid sits on the native control)
    document
      .querySelector('[data-testid="qd-chart-viz-filter"]')
      ?.closest('.q-field')
      ?.querySelector<HTMLElement>('.q-field__focusable-action')
      ?.click()
    await expect.poll(rowCount).toBe(10)

    await page.getByTestId('qd-chart-dataset-filter').click()
    await page.getByRole('option', { name: 'web_traffic' }).click()
    await expect.poll(rowCount).toBe(2)

    await page.getByTestId('qd-chart-link').first().click()
    expect(onEdit).toHaveBeenCalledTimes(1)
    await page.getByTestId('qd-chart-new').click()
    expect(onCreate).toHaveBeenCalledTimes(1)
  })

  test('duplicates and deletes (with confirmation)', async ({ db }) => {
    const onDuplicated = vi.fn()
    const onDeleted = vi.fn()
    await render(sized(QdChartList, 1100, 760), { props: { onDuplicated, onDeleted } })
    await expect.poll(rowCount).toBe(10)
    await page.getByTestId('qd-chart-duplicate').first().click()
    await expect.poll(() => onDuplicated.mock.calls.length).toBe(1)
    expect(db.charts.size).toBe(11)

    await page.getByTestId('qd-chart-delete').first().click()
    await page.getByTestId('qd-confirm-cancel').click()
    expect(onDeleted).not.toHaveBeenCalled()
    await page.getByTestId('qd-chart-delete').first().click()
    await page.getByTestId('qd-confirm-ok').click()
    await expect.poll(() => onDeleted.mock.calls.length).toBe(1)
    expect(db.charts.size).toBe(10)
  })

  test('loading skeleton, error banner with retry and empty state', async ({ worker, db }) => {
    worker.use(slow('/api/v1/chart/', 600))
    const first = await render(sized(QdChartList, 1100, 500))
    await expect.element(page.getByTestId('qd-loading')).toBeVisible()
    await expect.poll(rowCount).toBe(10)
    first.unmount()

    worker.resetHandlers()
    worker.use(serverError('/api/v1/chart/', { once: true }))
    const second = await render(sized(QdChartList, 1100, 500))
    await expect.element(page.getByTestId('qd-list-error')).toBeVisible()
    await page.getByTestId('qd-list-error').getByRole('button').click()
    await expect.poll(rowCount).toBe(10)
    second.unmount()

    db.charts.clear()
    await render(sized(QdChartList, 1100, 500))
    await expect.element(page.getByTestId('qd-empty-state')).toBeVisible()
  })
})

describe('QdDashboardList (FR-DB-1)', () => {
  test('cards and table view, search, published filter, actions', async ({ db }) => {
    const onOpen = vi.fn()
    const onEdit = vi.fn()
    await render(sized(QdDashboardList, 1100, 700), { props: { onOpen, onEdit } })
    await expect.element(page.getByTestId('qd-dashboard-card-1')).toBeVisible()
    await settle()
    await expect(page.getByTestId('qd-test-frame')).toMatchScreenshot('dashboard-list-cards')

    await page.getByTestId('qd-dashboard-card-1').getByTestId('qd-dashboard-link').click()
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }))
    await page.getByTestId('qd-dashboard-card-2').getByTestId('qd-dashboard-edit-action').click()
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }))

    // publish toggle (optimistic)
    await page
      .getByTestId('qd-dashboard-card-3')
      .getByTestId('qd-dashboard-toggle-published')
      .click()
    await expect.poll(() => db.dashboards.get(3)!.published).toBe(true)

    // search
    await page.getByTestId('qd-dashboard-search').fill('web')
    await expect
      .poll(() => document.querySelectorAll('[data-testid^="qd-dashboard-card-"]').length)
      .toBe(1)
    await page.getByTestId('qd-dashboard-search').fill('')
    await expect
      .poll(() => document.querySelectorAll('[data-testid^="qd-dashboard-card-"]').length)
      .toBe(3)

    // table view
    await page.getByTestId('qd-dashboard-view-list').click()
    await expect.element(page.getByTestId('qd-dashboard-table')).toBeVisible()
    await expect.poll(() => textOf(page.getByTestId('qd-dashboard-table'))).toMatch(/Web Traffic/)
  })

  test('creates, duplicates and deletes dashboards', async ({ db }) => {
    const onCreated = vi.fn()
    await render(sized(QdDashboardList, 1100, 700), { props: { onCreated } })
    // the chosen view is remembered per browser
    await page.getByTestId('qd-dashboard-view-cards').click()
    await expect.element(page.getByTestId('qd-dashboard-card-1')).toBeVisible()

    await page.getByTestId('qd-dashboard-new').click()
    await expect.element(page.getByTestId('qd-create-dashboard')).toBeVisible()
    await page.getByTestId('qd-create-dashboard-title').fill('Neu')
    // invalid slug blocks saving
    await page.getByTestId('qd-create-dashboard-slug').fill('Not Valid!')
    await expect.element(page.getByTestId('qd-create-dashboard-save')).toBeDisabled()
    await page.getByTestId('qd-create-dashboard-slug').fill('neu')
    await settle(100)
    await expect(page.getByTestId('qd-create-dashboard')).toMatchScreenshot(
      'create-dashboard-dialog',
    )
    await page.getByTestId('qd-create-dashboard-save').click()
    await expect.poll(() => onCreated.mock.calls.length).toBe(1)
    expect([...db.dashboards.values()].some((d) => d.slug === 'neu')).toBe(true)

    // duplicate (title "Kopie von …")
    await page.getByTestId('qd-dashboard-card-1').getByTestId('qd-dashboard-duplicate').click()
    await expect.poll(() => db.dashboards.size).toBe(5)

    // delete with confirmation
    await page.getByTestId('qd-dashboard-card-3').getByTestId('qd-dashboard-delete').click()
    await page.getByTestId('qd-confirm-ok').click()
    await expect.poll(() => db.dashboards.has(3)).toBe(false)
    await userEvent.keyboard('{Escape}')
  })
})

const count = (testid: string) => document.querySelectorAll(`[data-testid="${testid}"]`).length

describe('read-only lists (prop readonly)', () => {
  test('QdChartList offers nothing that changes a chart', async ({ db }) => {
    const onEdit = vi.fn()
    const onCreate = vi.fn()
    await render(sized(QdChartList, 1100, 760), { props: { readonly: true, onEdit, onCreate } })
    await expect.poll(rowCount).toBe(10)

    for (const id of ['qd-chart-new', 'qd-chart-edit', 'qd-chart-duplicate', 'qd-chart-delete'])
      expect(count(id), id).toBe(0)
    // the name is text, not a link into the chart builder
    expect(count('qd-chart-link')).toBe(0)
    expect(count('qd-chart-name')).toBe(10)
    await page.getByTestId('qd-chart-name').first().click()
    expect(onEdit).not.toHaveBeenCalled()
    expect(onCreate).not.toHaveBeenCalled()
    // reading stays: search, filters and the CSV export
    expect(count('qd-chart-csv')).toBe(10)
    await page.getByTestId('qd-chart-search').fill('revenue')
    await expect.poll(rowCount).toBeLessThan(10)
    expect(db.charts.size).toBe(10)
  })

  test('QdDashboardList only opens dashboards, as cards and as table', async ({ db }) => {
    const onOpen = vi.fn()
    const onEdit = vi.fn()
    await render(sized(QdDashboardList, 1100, 700), { props: { readonly: true, onOpen, onEdit } })
    await page.getByTestId('qd-dashboard-view-cards').click()
    await expect.element(page.getByTestId('qd-dashboard-card-1')).toBeVisible()

    const changing = [
      'qd-dashboard-new',
      'qd-dashboard-edit-action',
      'qd-dashboard-duplicate',
      'qd-dashboard-toggle-published',
      'qd-dashboard-delete',
    ]
    for (const id of changing) expect(count(id), id).toBe(0)
    expect(count('qd-dashboard-open')).toBe(3)
    await page.getByTestId('qd-dashboard-card-2').getByTestId('qd-dashboard-open').click()
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }))
    await page.getByTestId('qd-dashboard-card-1').getByTestId('qd-dashboard-link').click()
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }))

    await page.getByTestId('qd-dashboard-view-list').click()
    await expect.element(page.getByTestId('qd-dashboard-table')).toBeVisible()
    for (const id of changing) expect(count(id), id).toBe(0)
    expect(count('qd-dashboard-open')).toBe(3)

    expect(onEdit).not.toHaveBeenCalled()
    expect(db.dashboards.size).toBe(3)
    expect(db.dashboards.get(3)!.published).toBe(false)
    await page.getByTestId('qd-dashboard-view-cards').click()
  })

  test('empty read-only lists do not offer to create something', async ({ db }) => {
    db.charts.clear()
    const charts = await render(sized(QdChartList, 1100, 500), { props: { readonly: true } })
    await expect.element(page.getByTestId('qd-empty-state')).toBeVisible()
    expect(count('qd-empty-state-action')).toBe(0)
    charts.unmount()

    db.dashboards.clear()
    await render(sized(QdDashboardList, 1100, 500), { props: { readonly: true } })
    await expect.element(page.getByTestId('qd-empty-state')).toBeVisible()
    expect(count('qd-empty-state-action')).toBe(0)
    expect(count('qd-create-dashboard')).toBe(0)
  })

  test('without readonly the empty lists offer the first chart and dashboard', async ({ db }) => {
    db.charts.clear()
    const charts = await render(sized(QdChartList, 1100, 500))
    await expect.element(page.getByTestId('qd-empty-state-action')).toBeVisible()
    charts.unmount()

    db.dashboards.clear()
    await render(sized(QdDashboardList, 1100, 500))
    await expect.element(page.getByTestId('qd-empty-state-action')).toBeVisible()
  })
})
