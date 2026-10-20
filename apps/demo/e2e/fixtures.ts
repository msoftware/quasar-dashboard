import { test as base, expect, type Page, type TestInfo } from '@playwright/test'
import { defineNetworkFixture, type NetworkFixture } from '@msw/playwright'
import { createDb, createHandlers, type MockDb } from '@jentsch/mock-backend/playwright'

interface Fixtures {
  /** Fresh in-memory DB per test – inspectable from the test (Node process). */
  db: MockDb
  /** Simulated API latency in ms (default 0). */
  latencyMs: number
  network: NetworkFixture
}

export const test = base.extend<Fixtures>({
  latencyMs: [0, { option: true }],
  db: async ({}, use) => {
    await use(createDb({ now: () => new Date('2026-06-30T00:00:00Z') }))
  },
  network: [
    async ({ context, db, latencyMs }, use) => {
      const network = defineNetworkFixture({
        context,
        handlers: createHandlers({ db, latencyMs }),
        // the dev server (modules, assets, HMR) is not mocked
        onUnhandledFrame: 'bypass',
      })
      await network.enable()
      await use(network)
      await network.disable()
    },
    { auto: true },
  ],
})

export { expect }

/** Attaches a screenshot of a key step to the HTML report. */
export async function attachStep(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })
}

/** Collects the JSON bodies of `POST /api/v1/chart/data` requests. */
export function captureChartData(page: Page): Array<Record<string, unknown>> {
  const bodies: Array<Record<string, unknown>> = []
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().endsWith('/api/v1/chart/data')) {
      const body = req.postDataJSON() as Record<string, unknown> | null
      if (body) bodies.push(body)
    }
  })
  return bodies
}
