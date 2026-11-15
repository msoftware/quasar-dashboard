import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { appFetch } from '../api/app-fetch'

export interface SessionUser {
  name: string
  roles: string[]
}

/** Roles of the dashboard API (see `DashboardAccessInterceptor` in the backend). */
export const BI_VIEWER = 'BI_VIEWER'
export const BI_EDITOR = 'BI_EDITOR'

/**
 * Stands for the login state the app has already. The session itself is a cookie the browser
 * keeps; this store only knows who is logged in (`GET /api/session`), so the app can show the
 * right menu entries. What a user may really do is decided by the backend.
 */
export const useSessionStore = defineStore('session', () => {
  const user = ref<SessionUser | null>(null)

  const loggedIn = computed(() => user.value !== null)
  /** May change charts and dashboards. */
  const isEditor = computed(() => user.value?.roles.includes(BI_EDITOR) ?? false)
  /** May see dashboards (editors may, too). */
  const isViewer = computed(
    () => isEditor.value || (user.value?.roles.includes(BI_VIEWER) ?? false),
  )

  /** Asks the backend who is logged in, e.g. after a page reload. */
  async function restore(): Promise<void> {
    try {
      const response = await appFetch('/api/session')
      user.value = response.ok ? ((await response.json()) as SessionUser) : null
    } catch {
      user.value = null
    }
  }

  /** `true` if the credentials were accepted. */
  async function login(username: string, password: string): Promise<boolean> {
    const response = await appFetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })
    user.value = response.ok ? ((await response.json()) as SessionUser) : null
    return response.ok
  }

  async function logout(): Promise<void> {
    try {
      await appFetch('/api/session', { method: 'DELETE' })
    } finally {
      user.value = null
    }
  }

  /** The backend answered 401: the session ended on the server. */
  function expire(): void {
    user.value = null
  }

  return { user, loggedIn, isViewer, isEditor, restore, login, logout, expire }
})
