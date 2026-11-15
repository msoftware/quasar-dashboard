import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { useSessionStore } from '@/stores/session'

let calls: Array<{ input: RequestInfo | URL; init: RequestInit }>
let respond: () => Response | Promise<Response>

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  setActivePinia(createPinia())
  calls = []
  respond = () => json({ message: 'Not logged in' }, 401)
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ input, init })
    return Promise.resolve(respond())
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('session store', () => {
  test('starts logged out', () => {
    const session = useSessionStore()
    expect(session.user).toBeNull()
    expect(session.loggedIn).toBe(false)
    expect(session.isViewer).toBe(false)
    expect(session.isEditor).toBe(false)
  })

  test('restore asks the backend who is logged in', async () => {
    respond = () => json({ name: 'viewer', roles: ['BI_VIEWER'] })
    const session = useSessionStore()
    await session.restore()
    expect(calls[0]?.input).toBe('/api/session')
    expect(calls[0]?.init.method).toBeUndefined()
    expect(calls[0]?.init.credentials).toBe('same-origin')
    expect(session.user).toEqual({ name: 'viewer', roles: ['BI_VIEWER'] })
    expect(session.loggedIn).toBe(true)
  })

  test('restore without a session or without a server leaves nobody logged in', async () => {
    const session = useSessionStore()
    await session.restore()
    expect(session.loggedIn).toBe(false)

    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    await session.restore()
    expect(session.loggedIn).toBe(false)
  })

  test('login posts the credentials as JSON with the CSRF header', async () => {
    respond = () => json({ name: 'editor', roles: ['BI_EDITOR'] })
    const session = useSessionStore()
    expect(await session.login('editor', 'secret')).toBe(true)

    const { input, init } = calls[0]!
    expect(input).toBe('/api/session')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ username: 'editor', password: 'secret' })
    const headers = new Headers(init.headers)
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(headers.get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(session.user?.name).toBe('editor')
  })

  test('a refused login leaves nobody logged in', async () => {
    const session = useSessionStore()
    expect(await session.login('viewer', 'wrong')).toBe(false)
    expect(session.loggedIn).toBe(false)
  })

  test('a refused login ends an earlier login', async () => {
    respond = () => json({ name: 'viewer', roles: ['BI_VIEWER'] })
    const session = useSessionStore()
    await session.login('viewer', 'viewer')
    respond = () => json({ message: 'Invalid credentials' }, 401)
    expect(await session.login('editor', 'wrong')).toBe(false)
    expect(session.user).toBeNull()
  })

  test('logout ends the session on the server and in the app', async () => {
    respond = () => json({ name: 'viewer', roles: ['BI_VIEWER'] })
    const session = useSessionStore()
    await session.login('viewer', 'viewer')
    respond = () => new Response(null, { status: 204 })
    await session.logout()
    expect(calls[1]?.input).toBe('/api/session')
    expect(calls[1]?.init.method).toBe('DELETE')
    expect(new Headers(calls[1]?.init.headers).get('X-Requested-With')).toBe('XMLHttpRequest')
    expect(session.loggedIn).toBe(false)
  })

  test('logout clears the app even if the server cannot be reached', async () => {
    respond = () => json({ name: 'viewer', roles: ['BI_VIEWER'] })
    const session = useSessionStore()
    await session.login('viewer', 'viewer')
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(session.logout()).rejects.toThrow('Failed to fetch')
    expect(session.loggedIn).toBe(false)
  })

  test('expire ends the login in the app', async () => {
    respond = () => json({ name: 'viewer', roles: ['BI_VIEWER'] })
    const session = useSessionStore()
    await session.restore()
    session.expire()
    expect(session.loggedIn).toBe(false)
    expect(calls).toHaveLength(1) // no request: the server ended the session already
  })

  test('roles: readers see dashboards, editors change them, others do neither', async () => {
    const session = useSessionStore()
    const as = async (roles: string[]) => {
      respond = () => json({ name: 'x', roles })
      await session.restore()
      return { viewer: session.isViewer, editor: session.isEditor }
    }
    expect(await as(['BI_VIEWER'])).toEqual({ viewer: true, editor: false })
    expect(await as(['BI_EDITOR'])).toEqual({ viewer: true, editor: true })
    expect(await as(['ORDERS'])).toEqual({ viewer: false, editor: false })
    expect(await as([])).toEqual({ viewer: false, editor: false })
  })
})
