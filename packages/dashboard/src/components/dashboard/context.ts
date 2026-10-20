import { inject, type InjectionKey } from 'vue'
import type { DashboardViewStore } from '../../stores/dashboard-view'

/** The view store of the dashboard being rendered (provided by `QdDashboard`). */
export const QD_DASHBOARD_VIEW: InjectionKey<DashboardViewStore> = Symbol('qd-dashboard-view')

export function useDashboardView(): DashboardViewStore {
  const store = inject(QD_DASHBOARD_VIEW, null)
  if (!store)
    throw new Error(
      '[@jentsch/quasar-dashboard] dashboard items must be rendered inside QdDashboard',
    )
  return store
}

/** MIME type of elements dragged from the elements panel into the grid. */
export const DND_DASHBOARD_ELEMENT = 'application/x-qd-dashboard-element'
