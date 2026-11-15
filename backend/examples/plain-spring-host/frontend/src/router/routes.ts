import type { RouteRecordRaw } from 'vue-router'
import type { Access } from './guard'

declare module 'vue-router' {
  interface RouteMeta {
    /** Who may open the route; default `'user'` (logged in). */
    access?: Access
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    meta: { access: 'public' },
    component: () => import('@/pages/LoginPage.vue'),
  },
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      // ---- what the app had before ----
      { path: '', name: 'orders', component: () => import('@/pages/OrdersPage.vue') },
      {
        path: 'forbidden',
        name: 'forbidden',
        component: () => import('@/pages/ForbiddenPage.vue'),
      },

      // ---- new: the dashboard pages, below /bi ----
      // readers: a list of the published dashboards and the dashboard itself
      {
        path: 'bi/reports',
        name: 'reports',
        meta: { access: 'viewer' },
        component: () => import('@/pages/bi/ReportsPage.vue'),
      },
      {
        path: 'bi/dashboards/:idOrSlug',
        name: 'dashboard',
        meta: { access: 'viewer' },
        component: () => import('@/pages/bi/DashboardPage.vue'),
      },
      // editors: everything that creates or changes
      {
        path: 'bi/dashboards',
        name: 'dashboards',
        meta: { access: 'editor' },
        component: () => import('@/pages/bi/DashboardsPage.vue'),
      },
      {
        path: 'bi/charts',
        name: 'charts',
        meta: { access: 'editor' },
        component: () => import('@/pages/bi/ChartsPage.vue'),
      },
      {
        path: 'bi/explore',
        name: 'explore',
        meta: { access: 'editor' },
        component: () => import('@/pages/bi/ExplorePage.vue'),
      },
      {
        path: 'bi/datasets',
        name: 'datasets',
        meta: { access: 'editor' },
        component: () => import('@/pages/bi/DatasetsPage.vue'),
      },
      {
        path: 'bi/datasets/:id',
        name: 'dataset',
        meta: { access: 'editor' },
        component: () => import('@/pages/bi/DatasetPage.vue'),
      },
    ],
  },
  {
    path: '/:catchAll(.*)*',
    meta: { access: 'public' },
    component: () => import('@/pages/ErrorNotFound.vue'),
  },
]

export default routes
