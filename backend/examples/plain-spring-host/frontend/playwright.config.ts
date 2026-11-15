import { defineConfig, devices } from '@playwright/test'

/** Own port, so a server started by hand on 8080 is never picked up by accident. */
const PORT = Number(process.env.HOST_E2E_PORT ?? 18090)

/**
 * Browser tests of the whole example: the built frontend, delivered by the Jetty server of the
 * backend, with its real APIs and databases (H2 in memory). Nothing is mocked.
 */
export default defineConfig({
  testDir: './e2e',
  // one server with one database for all tests: no parallel runs
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: '../../../../test-results/host-playwright-report' }],
    ['junit', { outputFile: '../../../../test-results/host-e2e-junit.xml' }],
  ],
  outputDir: '../../../../test-results/host-playwright-artifacts',
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    locale: 'de-DE',
    timezoneId: 'UTC',
    viewport: { width: 1440, height: 900 },
  },
  expect: { timeout: 15_000 },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    // builds frontend and backend, then starts the server (see the script)
    command: 'node e2e/start-host.mjs',
    env: { HOST_E2E_PORT: String(PORT) },
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
})
