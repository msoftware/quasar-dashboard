/** Who may open a route (`meta.access`). */
export type Access = 'public' | 'user' | 'viewer' | 'editor'

export interface SessionState {
  loggedIn: boolean
  isViewer: boolean
  isEditor: boolean
}

export type Decision = 'allow' | 'login' | 'forbidden'

/**
 * Decides whether a route may be opened. This only keeps users away from pages that would show
 * them errors; the backend checks every request on its own.
 */
export function decide(access: Access | undefined, session: SessionState): Decision {
  const required = access ?? 'user'
  if (required === 'public') return 'allow'
  if (!session.loggedIn) return 'login'
  if (required === 'viewer' && !session.isViewer) return 'forbidden'
  if (required === 'editor' && !session.isEditor) return 'forbidden'
  return 'allow'
}
