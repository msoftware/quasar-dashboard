import { expect, type Page } from '@playwright/test'

/**
 * Picks an option of a Quasar select identified by its data-testid. Multi selects stay open and are
 * closed with Escape (never for single selects: Escape would close a surrounding dialog).
 */
export async function selectOption(
  page: Page,
  testId: string,
  option: string | RegExp,
  opts: { multiple?: boolean } = {},
): Promise<void> {
  // the testid sits on the select's hidden focus target; click its field (Firefox/WebKit)
  await page
    .getByTestId(testId)
    .locator('xpath=ancestor::label[contains(@class, "q-field")]')
    .click()
  await page.getByRole('option', { name: option }).first().click()
  if (opts.multiple) await page.keyboard.press('Escape')
}

/** Adds a saved metric via the metric editor of the control `controlName`. */
export async function addSavedMetric(
  page: Page,
  controlName: string,
  metric: RegExp,
): Promise<void> {
  await page.getByTestId(`qd-control-${controlName}`).getByTestId('qd-metric-add').click()
  await page.getByTestId('qd-metric-tab-saved').click()
  await selectOption(page, 'qd-metric-saved-select', metric)
  await page.getByTestId('qd-metric-save').click()
}

/** Adds an ad-hoc metric (column + optional aggregate; a sensible aggregate is preselected). */
export async function addAdhocMetric(
  page: Page,
  controlName: string,
  column: RegExp,
  aggregate?: RegExp,
): Promise<void> {
  await page.getByTestId(`qd-control-${controlName}`).getByTestId('qd-metric-add').click()
  await selectOption(page, 'qd-metric-column', column)
  if (aggregate) await selectOption(page, 'qd-metric-aggregate', aggregate)
  await page.getByTestId('qd-metric-save').click()
}

/** Runs the query in the builder and waits for the viz. */
export async function runChart(page: Page, vizType: string): Promise<void> {
  await expect(page.getByTestId('qd-run')).toBeEnabled()
  await page.getByTestId('qd-run').click()
  // gallery tiles share the testid prefix; only the rendered chart in the preview counts
  await expect(
    page.getByTestId('qd-explore-preview').getByTestId(`qd-viz-${vizType}`),
  ).toBeVisible()
}

/** Saves the chart under a name (new chart). */
export async function saveChart(page: Page, name: string): Promise<void> {
  await page.getByTestId('qd-save').click()
  await page.getByTestId('qd-save-name').fill(name)
  await page.getByTestId('qd-save-confirm').click()
  await expect(page.getByTestId('qd-save-dialog')).toBeHidden()
  await expect(page).toHaveURL(/\/explore\?chart=\d+/)
}
