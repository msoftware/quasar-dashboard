import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      { path: '', name: 'home', component: () => import('@/pages/IndexPage.vue') },
      { path: 'datasets', name: 'datasets', component: () => import('@/pages/DatasetsPage.vue') },
      { path: 'datasets/:id', name: 'dataset', component: () => import('@/pages/DatasetPage.vue') },
      { path: 'charts', name: 'charts', component: () => import('@/pages/ChartsPage.vue') },
      { path: 'explore', name: 'explore', component: () => import('@/pages/ExplorePage.vue') },
      {
        path: 'dashboards',
        name: 'dashboards',
        component: () => import('@/pages/DashboardsPage.vue'),
      },
      {
        path: 'dashboards/:idOrSlug',
        name: 'dashboard',
        component: () => import('@/pages/DashboardPage.vue'),
      },
      {
        path: 'playground',
        name: 'playground',
        component: () => import('@/pages/PlaygroundPage.vue'),
      },
    ],
  },
  {
    path: '/:catchAll(.*)*',
    component: () => import('@/pages/ErrorNotFound.vue'),
  },
]

export default routes
