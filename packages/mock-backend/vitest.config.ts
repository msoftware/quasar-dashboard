import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    name: 'mock-backend',
    environment: 'node',
    include: ['test/**/*.test.ts'],
    reporters: ['default', ['junit', { outputFile: '../../test-results/mock-backend-junit.xml' }]],
  },
})
