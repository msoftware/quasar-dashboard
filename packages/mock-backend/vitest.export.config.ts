import { defineConfig } from 'vitest/config'

/** Fixture export for the Spring Boot backend (`pnpm export:backend-fixtures`), not part of `test`. */
export default defineConfig({
  test: {
    name: 'mock-backend-export',
    environment: 'node',
    include: ['scripts/**/*.export.ts'],
  },
})
