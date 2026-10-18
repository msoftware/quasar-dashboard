/** Semantically invalid query (unknown column/metric, wrong operator …) → HTTP 422. */
export class QueryValidationError extends Error {
  constructor(
    message: string,
    public readonly errorType = 'INVALID_QUERY_ERROR',
    public readonly extra: Record<string, unknown> = {},
  ) {
    super(message)
    this.name = 'QueryValidationError'
  }
}
