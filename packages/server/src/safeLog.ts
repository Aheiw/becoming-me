const SAFE_ERROR_NAMES = new Set([
  'AbortError',
  'AI_APICallError',
  'AI_JSONParseError',
  'AI_NoContentGeneratedError',
  'AI_NoObjectGeneratedError',
  'AI_TypeValidationError',
  'Error',
  'PostgresError',
  'SyntaxError',
  'TimeoutError',
  'TypeError',
  'ZodError',
])

const SAFE_PROVIDER_CODES = new Set([
  'bad_request',
  'context_length_exceeded',
  'forbidden',
  'insufficient_quota',
  'invalid_api_key',
  'invalid_json_schema',
  'invalid_request_error',
  'model_not_found',
  'not_found',
  'overloaded_error',
  'rate_limit_exceeded',
  'server_error',
  'unauthorized',
])

function safeErrorName(error: unknown): string {
  return error instanceof Error && SAFE_ERROR_NAMES.has(error.name) ? error.name : 'Error'
}

function providerCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const outer = error as Record<string, unknown>
  const data = typeof outer.data === 'object' && outer.data !== null
    ? outer.data as Record<string, unknown>
    : undefined
  const nested = typeof data?.error === 'object' && data.error !== null
    ? data.error as Record<string, unknown>
    : typeof outer.error === 'object' && outer.error !== null
      ? outer.error as Record<string, unknown>
      : undefined
  const code = nested?.code ?? outer.code
  return typeof code === 'string' && SAFE_PROVIDER_CODES.has(code) ? code : undefined
}

/** Extracts an allow-listed diagnostic summary. Never returns error messages or payloads. */
export function safeErrorDetails(error: unknown) {
  const details: { errorName: string; causeName?: string; status?: number; code?: string } = {
    errorName: safeErrorName(error),
  }

  if (error instanceof Error && error.cause instanceof Error) {
    details.causeName = safeErrorName(error.cause)
  }

  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>
    const status = record.statusCode ?? record.status
    if (typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599) {
      details.status = status
    }
  }

  const code = providerCode(error)
  if (code) details.code = code
  return details
}

export function logSafeError(label: string, error: unknown): void {
  console.error(label, JSON.stringify(safeErrorDetails(error)))
}
