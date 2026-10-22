import { ApiError } from '../../api'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** Localized, user facing message of an error. */
export function errorMessage(error: unknown, t: Translate): string {
  if (!error) return t('qd.errors.generic')
  if (error instanceof ApiError) {
    switch (error.kind) {
      case 'network':
        return t('qd.errors.network')
      case 'timeout':
        return t('qd.errors.timeout')
      default:
        break
    }
    if (error.status === 404) return t('qd.errors.notFound')
    if (error.status === 409)
      return t(error.fieldErrors.version ? 'qd.errors.staleVersion' : 'qd.errors.conflict')
    if (error.status === 400 || error.status === 422)
      return t('qd.errors.validation', { message: error.message })
    if (error.status >= 500) return t('qd.errors.server', { status: error.status })
    return error.message || t('qd.errors.generic')
  }
  return error instanceof Error && error.message ? error.message : t('qd.errors.generic')
}
