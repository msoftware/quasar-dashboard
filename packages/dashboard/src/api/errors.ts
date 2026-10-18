import type { ApiErrorBody } from '../types/api'

/** Classification of an API failure. */
export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'abort'

/**
 * Normalized API error. `status` is the HTTP status, or `0` for network errors, timeouts and aborts.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public body: ApiErrorBody | null,
    message: string,
    public kind: ApiErrorKind = 'http',
  ) {
    super(message)
    this.name = 'ApiError'
  }

  /** Field errors of a 400/422 response (`message` as record). */
  get fieldErrors(): Record<string, string[]> {
    const m = this.body?.message
    return m && typeof m === 'object' ? m : {}
  }

  get isAbort(): boolean {
    return this.kind === 'abort'
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError
}

/** `true` for errors caused by an intentional abort (query changed, component unmounted). */
export function isAbortError(e: unknown): boolean {
  if (e instanceof ApiError) return e.kind === 'abort'
  return e instanceof DOMException && e.name === 'AbortError'
}

/** Human readable message from an error body (string message, first field error or first `errors[]` entry). */
export function messageFromBody(body: ApiErrorBody | null, fallback: string): string {
  if (!body) return fallback
  if (typeof body.message === 'string' && body.message) return body.message
  if (body.message && typeof body.message === 'object') {
    const entries = Object.entries(body.message)
    if (entries.length > 0) {
      return entries.map(([field, msgs]) => `${field}: ${msgs.join(', ')}`).join('; ')
    }
  }
  return body.errors?.[0]?.message ?? fallback
}

/** Normalizes anything thrown during a request into an `ApiError`. */
export function toApiError(e: unknown, userSignal?: AbortSignal): ApiError {
  if (e instanceof ApiError) return e
  if (userSignal?.aborted) return new ApiError(0, null, 'Request aborted', 'abort')
  if (e instanceof DOMException && e.name === 'TimeoutError') {
    return new ApiError(0, null, 'Request timed out', 'timeout')
  }
  if (e instanceof DOMException && e.name === 'AbortError') {
    return new ApiError(0, null, 'Request aborted', 'abort')
  }
  const message = e instanceof Error ? e.message : String(e)
  return new ApiError(0, null, message || 'Network error', 'network')
}

/** Parses an error response body (JSON or text). */
export async function errorFromResponse(res: Response): Promise<ApiError> {
  let body: ApiErrorBody | null = null
  const text = await res.text().catch(() => '')
  if (text) {
    try {
      const parsed = JSON.parse(text) as unknown
      if (parsed && typeof parsed === 'object' && 'message' in parsed) body = parsed as ApiErrorBody
      else body = { message: text }
    } catch {
      body = { message: text }
    }
  }
  return new ApiError(res.status, body, messageFromBody(body, `HTTP ${res.status}`))
}
