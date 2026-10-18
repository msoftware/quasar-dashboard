import type { Plugin } from 'vue'

export interface QuasarDashboardOptions {
  baseUrl: string
}

export function createQuasarDashboard(options: QuasarDashboardOptions): Plugin {
  return { install: () => void options }
}
