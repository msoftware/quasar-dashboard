import { describe, expect, test } from 'vitest'
import { decide, type SessionState } from '@/router/guard'

const anonymous: SessionState = { loggedIn: false, isViewer: false, isEditor: false }
const clerk: SessionState = { loggedIn: true, isViewer: false, isEditor: false }
const viewer: SessionState = { loggedIn: true, isViewer: true, isEditor: false }
const editor: SessionState = { loggedIn: true, isViewer: true, isEditor: true }

describe('route guard', () => {
  test('public routes are open for everybody', () => {
    for (const session of [anonymous, clerk, viewer, editor]) {
      expect(decide('public', session)).toBe('allow')
    }
  })

  test('everything else needs a login', () => {
    expect(decide('user', anonymous)).toBe('login')
    expect(decide('viewer', anonymous)).toBe('login')
    expect(decide('editor', anonymous)).toBe('login')
  })

  test('a route without meta.access needs a login, nothing more', () => {
    expect(decide(undefined, anonymous)).toBe('login')
    expect(decide(undefined, clerk)).toBe('allow')
  })

  test('the pages of the app are open for every logged-in user', () => {
    for (const session of [clerk, viewer, editor]) expect(decide('user', session)).toBe('allow')
  })

  test('dashboards need a reader or an editor', () => {
    expect(decide('viewer', clerk)).toBe('forbidden')
    expect(decide('viewer', viewer)).toBe('allow')
    expect(decide('viewer', editor)).toBe('allow')
  })

  test('builder and lists need an editor', () => {
    expect(decide('editor', clerk)).toBe('forbidden')
    expect(decide('editor', viewer)).toBe('forbidden')
    expect(decide('editor', editor)).toBe('allow')
  })
})
