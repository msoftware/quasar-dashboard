import type { Page } from '@playwright/test'
import { attachStep, expect, test } from './fixtures'

const gridItem = (page: Page, id: string) =>
  page.locator(`.qd-dashboard-grid [data-item-id="${id}"]`)

test.describe('Dashboards', () => {
  test('E-10: create dashboard, add charts + markdown, move/resize, save, reload → identical layout', async ({
    page,
    db,
  }, testInfo) => {
    await page.goto('/dashboards')
    await page.getByTestId('qd-dashboard-new').click()
    await page.getByTestId('qd-create-dashboard-title').fill('E2E Dashboard')
    await page.getByTestId('qd-create-dashboard-slug').fill('e2e-dashboard')
    await page.getByTestId('qd-create-dashboard-save').click()
    await expect(page).toHaveURL(/\/dashboards\/e2e-dashboard\?edit=1$/)
    await expect(page.getByTestId('qd-edit-badge')).toBeVisible()

    for (const id of [1, 3, 4]) await page.getByTestId(`qd-element-chart-${id}`).click()
    await page.getByTestId('qd-elements-tab-layout').click()
    await page.getByTestId('qd-element-markdown').click()
    await expect(page.locator('.qd-dashboard-grid [data-item-id]')).toHaveCount(4)
    await expect(page.getByTestId('qd-viz-bar')).toBeVisible()
    await expect(gridItem(page, 'chart-1')).toHaveAttribute('data-x', '0')
    await attachStep(page, testInfo, 'items added')

    // drag chart-1 by its handle from x=0 to x=6
    const grid = await page.getByTestId('qd-dashboard-grid').boundingBox()
    const handle = gridItem(page, 'chart-1').getByTestId('qd-drag-handle')
    const box = await handle.boundingBox()
    if (!grid || !box) throw new Error('no geometry')
    const colWidth = grid.width / 12
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + colWidth * 3, box.y + box.height / 2, {
      steps: 5,
    })
    await page.mouse.move(box.x + box.width / 2 + colWidth * 6, box.y + box.height / 2, {
      steps: 5,
    })
    await page.mouse.up()
    await expect(gridItem(page, 'chart-1')).toHaveAttribute('data-x', '6')

    // keyboard resize of the big number (Shift+ArrowRight)
    await gridItem(page, 'chart-4').focus()
    await page.keyboard.press('Shift+ArrowRight')
    await expect(gridItem(page, 'chart-4')).toHaveAttribute('data-w', '4')
    await attachStep(page, testInfo, 'moved and resized')

    const putRequest = page.waitForRequest(
      (r) => r.method() === 'PUT' && /\/api\/v1\/dashboard\/\d+$/.test(r.url()),
    )
    await page.getByTestId('qd-dashboard-save').click()
    const body = (await putRequest).postDataJSON() as {
      position_json: { layout: Array<{ i: string; x: number; w: number }> }
    }
    expect(body.position_json.layout.find((l) => l.i === 'chart-1')?.x).toBe(6)
    await expect(page.getByTestId('qd-edit-badge')).toBeHidden()

    const saved = [...db.dashboards.values()].find((d) => d.slug === 'e2e-dashboard')!
    const layoutBefore = saved.position_json.layout.map(({ i, x, y, w, h }) => ({ i, x, y, w, h }))
    expect(layoutBefore.find((l) => l.i === 'chart-1')).toMatchObject({ x: 6 })
    expect(layoutBefore.find((l) => l.i === 'chart-4')).toMatchObject({ w: 4 })
    expect(saved.position_json.items.filter((i) => i.type === 'markdown')).toHaveLength(1)

    await page.reload()
    await expect(gridItem(page, 'chart-1')).toHaveAttribute('data-x', '6')
    for (const l of layoutBefore) {
      await expect(gridItem(page, l.i)).toHaveAttribute('data-x', String(l.x))
      await expect(gridItem(page, l.i)).toHaveAttribute('data-y', String(l.y))
      await expect(gridItem(page, l.i)).toHaveAttribute('data-w', String(l.w))
    }
    await attachStep(page, testInfo, 'reloaded')
  })

  test('undo/redo with Ctrl+Z / Ctrl+Y and discard', async ({ page }) => {
    await page.goto('/dashboards/empty?edit=1')
    await page.getByTestId('qd-element-chart-1').click()
    await page.getByTestId('qd-element-chart-3').click()
    await expect(page.locator('.qd-dashboard-grid [data-item-id]')).toHaveCount(2)
    await page.getByTestId('qd-dashboard-title').click()
    await page.keyboard.press('Control+z')
    await expect(page.locator('.qd-dashboard-grid [data-item-id]')).toHaveCount(1)
    await page.keyboard.press('Control+y')
    await expect(page.locator('.qd-dashboard-grid [data-item-id]')).toHaveCount(2)
    await page.getByTestId('qd-dashboard-discard').click()
    await expect(page.getByTestId('qd-dashboard-empty')).toBeVisible()
  })

  test('E-16: delete chart and dashboard with confirmation; orphaned chart item', async ({
    page,
    db,
  }, testInfo) => {
    // a chart deleted elsewhere (backend without cleanup) → "Chart nicht gefunden", removable in edit mode
    db.charts.delete(10)
    await page.goto('/dashboards/web-traffic')
    await expect(page.getByTestId('qd-chart-missing')).toBeVisible()
    await page.getByTestId('qd-dashboard-edit').click()
    await page.getByTestId('qd-chart-missing-action').click()
    await expect(page.getByTestId('qd-chart-missing')).toHaveCount(0)
    await page.getByTestId('qd-dashboard-save').click()
    await expect(page.getByTestId('qd-edit-badge')).toBeHidden()
    expect(db.dashboards.get(2)!.position_json.items.map((i) => i.id)).toEqual(['chart-9'])
    await attachStep(page, testInfo, 'orphan removed')

    // delete a chart via the list: the backend removes it from dashboards as well
    await page.goto('/charts')
    await page.getByTestId('qd-chart-search').fill('Revenue by Region')
    await expect(page.getByTestId('qd-chart-link')).toHaveCount(2)
    await page
      .getByRole('row', { name: /^Revenue by Region/ })
      .getByTestId('qd-chart-delete')
      .click()
    await expect(page.getByRole('dialog')).toContainText('Revenue by Region')
    await page.getByTestId('qd-confirm-cancel').click()
    expect(db.charts.has(1)).toBe(true)
    await page
      .getByRole('row', { name: /^Revenue by Region/ })
      .getByTestId('qd-chart-delete')
      .click()
    await page.getByTestId('qd-confirm-ok').click()
    await expect.poll(() => db.charts.has(1)).toBe(false)
    expect(
      db.dashboards.get(1)!.position_json.items.some((i) => i.type === 'chart' && i.chartId === 1),
    ).toBe(false)

    // delete a dashboard (charts are kept)
    await page.goto('/dashboards')
    await page.getByTestId('qd-dashboard-view-list').click()
    await page
      .getByRole('row', { name: /Leeres Dashboard/ })
      .getByTestId('qd-dashboard-delete')
      .click()
    await page.getByTestId('qd-confirm-ok').click()
    await expect(page.getByRole('row', { name: /Leeres Dashboard/ })).toHaveCount(0)
    expect(db.dashboards.has(3)).toBe(false)
    expect(db.charts.size).toBe(8)
    await attachStep(page, testInfo, 'deleted')
  })

  test('E-19: XSS in markdown is neutralized', async ({ page, db }) => {
    let alerted = false
    page.on('dialog', async (d) => {
      alerted = true
      await d.dismiss()
    })
    await page.goto('/dashboards/empty?edit=1')
    await page.getByTestId('qd-elements-tab-layout').click()
    await page.getByTestId('qd-element-markdown').click()
    await page.getByTestId('qd-markdown-edit').click()
    await page
      .getByTestId('qd-markdown-input')
      .fill('<img src=x onerror=alert(1)>\n\n[x](javascript:alert(1))\n\n[ok](https://example.com)')
    await expect(
      page.getByTestId('qd-markdown-preview').locator('a[href="https://example.com"]'),
    ).toHaveAttribute('rel', 'noopener noreferrer')
    await page.getByTestId('qd-markdown-apply').click()
    await page.getByTestId('qd-dashboard-save').click()
    await expect(page.getByTestId('qd-edit-badge')).toBeHidden()
    await page.reload()
    const md = page.locator('.qd-dashboard-grid').getByTestId('qd-markdown')
    await expect(md).toContainText('<img src=x onerror=alert(1)>')
    await expect(md.locator('img')).toHaveCount(0)
    await expect(md.locator('a[href^="javascript:"]')).toHaveCount(0)
    await expect(md.locator('a[href="https://example.com"]')).toHaveAttribute('target', '_blank')
    expect(alerted).toBe(false)
    expect(JSON.stringify(db.dashboards.get(3)!.position_json)).toContain('onerror')
  })
})

test.describe('Dashboard revisit', () => {
  test.use({ latencyMs: 150 })

  test('opening the same dashboard a second time loads its charts', async ({ page }) => {
    await page.goto('/dashboards/sales-overview')
    await expect(page.getByTestId('qd-viz-bar')).toBeVisible()
    await page.getByTestId('demo-nav-dashboards').click()
    await page.getByTestId('qd-dashboard-card-1').getByTestId('qd-dashboard-link').click()
    await expect(page).toHaveURL(/\/dashboards\/sales-overview/)
    // the store survives the route change; the race behind the former stuck "loading" state is
    // timing dependent and covered deterministically by the store unit test
    for (const id of [4, 1, 2]) {
      const item = page.getByTestId(`qd-item-chart-${id}`)
      await expect(item.locator('[data-testid^="qd-viz-"]')).toBeVisible()
      await expect(item.getByTestId('qd-loading')).toHaveCount(0)
    }
  })
})
