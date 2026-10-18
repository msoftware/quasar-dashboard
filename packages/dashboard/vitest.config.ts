import { defineConfig, mergeConfig } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'
import { fileURLToPath } from 'node:url'
import viteConfig from './vite.config.ts'

const screenshotDir = fileURLToPath(
  new URL('../../test-results/vitest-screenshots', import.meta.url),
).replace(/\\/g, '/')

export default mergeConfig(
  viteConfig,
  defineConfig({
    // the demo's MSW worker script is served to the browser project
    publicDir: '../../apps/demo/public',
    define: { __QD_SCREENSHOT_DIR__: JSON.stringify(screenshotDir) },
    // pre-bundle everything the browser tests load lazily (avoids reloads mid-run)
    optimizeDeps: {
      include: [
        'vue',
        'quasar',
        'pinia',
        'vue-i18n',
        'vue-echarts',
        'echarts/core',
        'echarts/charts',
        'echarts/components',
        'echarts/renderers',
        'markdown-it',
        'dompurify',
        'grid-layout-plus',
        'msw',
        'msw/browser',
        'vitest-browser-vue',
      ],
    },
    test: {
      reporters: ['default', ['junit', { outputFile: '../../test-results/dashboard-junit.xml' }]],
      coverage: {
        provider: 'v8',
        reporter: ['text', 'html', 'lcov', 'json-summary'],
        reportsDirectory: '../../test-results/coverage',
        include: ['src/**/*.{ts,vue}'],
        exclude: ['src/**/*.d.ts', 'src/i18n/de.ts', 'src/i18n/en.ts'],
        // NFR-8: ≥ 80 % lines and branches for the core modules, ≥ 70 % overall
        thresholds: {
          lines: 70,
          branches: 70,
          'src/utils/**': { lines: 80, branches: 80 },
          'src/api/**': { lines: 80, branches: 80 },
          'src/stores/**': { lines: 80, branches: 80 },
          'src/viz/*/{buildQuery,transformProps}.ts': { lines: 80, branches: 80 },
        },
      },
      projects: [
        {
          extends: true,
          test: {
            name: 'unit',
            environment: 'node',
            include: ['test/unit/**/*.test.ts'],
            setupFiles: ['test/setup/node.ts'],
          },
        },
        {
          extends: true,
          test: {
            name: 'browser',
            include: ['test/browser/**/*.browser.test.ts'],
            setupFiles: ['test/setup/browser.ts'],
            browser: {
              enabled: true,
              headless: true,
              provider: playwright(),
              instances: [{ browser: 'chromium' }],
              viewport: { width: 1280, height: 800 },
              screenshotFailures: true,
              expect: {
                toMatchScreenshot: {
                  comparatorName: 'pixelmatch',
                  comparatorOptions: { allowedMismatchedPixelRatio: 0.01 },
                },
              },
            },
          },
        },
      ],
    },
  }),
)
