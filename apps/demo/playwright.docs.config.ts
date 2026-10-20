import { defineConfig } from '@playwright/test'
import base from './playwright.config'

/**
 * Screenshots of the user guide (`docs/benutzerhandbuch/bilder`). Uses the E2E dev server and mock
 * fixtures, so every run starts from the seed data: `pnpm --filter demo docs:screenshots`.
 */
export default defineConfig({
  ...base,
  testDir: './docs-shots',
  testMatch: '*.shots.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: '../../test-results/docs-shots',
  use: {
    ...base.use,
    screenshot: 'off',
    video: 'off',
    trace: 'off',
    viewport: { width: 1280, height: 800 },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
})
