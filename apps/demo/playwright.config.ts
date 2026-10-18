import { defineConfig, devices } from '@playwright/test'

/**
 * Own port for the E2E dev server: `reuseExistingServer` must never pick up a `pnpm dev` server on
 * 9000, which runs in mock mode (in-page MSW instead of the Playwright network fixture).
 */
const PORT = Number(process.env.QD_E2E_PORT ?? 9010)

/**
 * E2E tests against the demo app. The app runs with VITE_MOCK_API=false; the API is mocked with
 * @msw/playwright (page.route) using the same handlers as the in-browser mock.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  // the dev server compiles modules on first request; keep parallel load moderate
  workers: process.env.CI ? 2 : 4,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: '../../test-results/playwright-report' }],
    ['junit', { outputFile: '../../test-results/e2e-junit.xml' }],
  ],
  outputDir: '../../test-results/playwright-artifacts',
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: { mode: 'on', fullPage: true },
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    locale: 'de-DE',
    timezoneId: 'UTC',
    viewport: { width: 1440, height: 900 },
  },
  expect: {
    timeout: 15_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    // NFR-7: optional (QD_E2E_ALL_BROWSERS=true, needs `playwright install firefox webkit`);
    // the screenshot baselines are Chromium-only
    ...(process.env.QD_E2E_ALL_BROWSERS === 'true'
      ? [
          {
            name: 'firefox',
            ignoreSnapshots: true,
            use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } },
          },
          {
            name: 'webkit',
            ignoreSnapshots: true,
            use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
          },
        ]
      : []),
  ],
  webServer: {
    command: `pnpm quasar dev --port ${PORT} --mode spa`,
    env: { VITE_MOCK_API: 'false', QD_ENV: 'e2e' },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
