import { afterEach, expect, it, vi } from 'vitest'
import { safeErrorMeta } from './llm/modelFailure.js'
import { logSafeError, safeErrorDetails } from './safeLog.js'

afterEach(() => vi.restoreAllMocks())

it('keeps only allow-listed metadata and never logs error payloads', () => {
  const error = new Error('PRIVATE_MESSAGE_DO_NOT_LOG', {
    cause: new Error('PRIVATE_CAUSE_DO_NOT_LOG'),
  }) as Error & {
    statusCode: number
    data: { error: { code: string; message: string } }
    responseBody: string
  }
  error.name = 'AI_APICallError'
  error.statusCode = 503
  error.data = { error: { code: 'server_error', message: 'PRIVATE_PROVIDER_BODY_DO_NOT_LOG' } }
  error.responseBody = 'PRIVATE_OUTPUT_DO_NOT_LOG'

  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  logSafeError('[test] failed', error)

  expect(safeErrorDetails(error)).toEqual({
    errorName: 'AI_APICallError',
    causeName: 'Error',
    status: 503,
    code: 'server_error',
  })
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/PRIVATE_(?:MESSAGE|CAUSE|PROVIDER_BODY|OUTPUT)_DO_NOT_LOG/)
})

it('drops arbitrary provider codes and unrecognized error names', () => {
  const error = Object.assign(new Error('PRIVATE'), {
    name: 'PRIVATE_NAME_DO_NOT_LOG',
    code: 'PRIVATE_CODE_DO_NOT_LOG',
    status: 'PRIVATE_STATUS_DO_NOT_LOG',
  })

  expect(safeErrorDetails(error)).toEqual({ errorName: 'Error' })
})

it('does not log untrusted validation paths from model output', () => {
  const error = new Error('PRIVATE_MODEL_OUTPUT_DO_NOT_LOG', {
    cause: { issues: [{ path: ['PRIVATE_FIELD_DO_NOT_LOG'], code: 'invalid_type' }] },
  })
  const meta = safeErrorMeta(error, {
    stage: 'read', transport: 'chat-tool',
  })

  expect(meta).toMatchObject({ zodIssueCodes: ['invalid_type'] })
  expect(JSON.stringify(meta)).not.toMatch(/PRIVATE_(?:MODEL_OUTPUT|FIELD)_DO_NOT_LOG/)
})
