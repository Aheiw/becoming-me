import { afterEach, expect, it, vi } from 'vitest'

const { generateObject } = vi.hoisted(() => ({ generateObject: vi.fn() }))

vi.mock('ai', async importOriginal => {
  const actual = await importOriginal<typeof import('ai')>()
  return { ...actual, generateObject }
})

import { extractFromDocument, generateInterviewResponse } from './provider.js'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  generateObject.mockReset()
})

function stubLocalProvider() {
  vi.stubEnv('BECOMING_ME_LOCAL', '1')
  vi.stubEnv('LLM_PROVIDER', 'openai')
  vi.stubEnv('LLM_MODEL', 'test-only')
  vi.stubEnv('OPENAI_API_KEY', 'mock-key')
  vi.stubEnv('OPENAI_BASE_URL', 'https://example.invalid/v1')
}

function privateStructuredError() {
  const error = new Error('PRIVATE_PROVIDER_MESSAGE_DO_NOT_LOG') as Error & {
    text: string
    cause: { value: string; responseBody: string }
  }
  error.name = 'AI_NoObjectGeneratedError'
  error.text = 'PRIVATE_MODEL_OUTPUT_DO_NOT_LOG'
  error.cause = {
    value: 'PRIVATE_PROMPT_OR_OUTPUT_DO_NOT_LOG',
    responseBody: 'PRIVATE_PROVIDER_BODY_DO_NOT_LOG',
  }
  return error
}

it('does not log prompt, generated output, or provider details for structured document failures', async () => {
  stubLocalProvider()
  generateObject.mockRejectedValue(privateStructuredError())
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})

  await expect(extractFromDocument('Synthetic document content.')).rejects.toMatchObject({
    name: 'ModelStructuredOutputError',
  })

  const logs = JSON.stringify(warning.mock.calls)
  expect(logs).not.toMatch(/PRIVATE_(?:PROVIDER_MESSAGE|MODEL_OUTPUT|PROMPT_OR_OUTPUT|PROVIDER_BODY)_DO_NOT_LOG/)
  expect(warning).toHaveBeenCalledTimes(2)
})

it('does not log conversation or model output for structured interview failures', async () => {
  stubLocalProvider()
  generateObject.mockRejectedValue(privateStructuredError())
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})

  await expect(generateInterviewResponse('Synthetic system prompt.', [
    { role: 'user', content: 'PRIVATE_CONVERSATION_DO_NOT_LOG' },
  ])).rejects.toMatchObject({ name: 'ModelStructuredOutputError' })

  const logs = JSON.stringify(warning.mock.calls)
  expect(logs).not.toMatch(/PRIVATE_(?:PROVIDER_MESSAGE|MODEL_OUTPUT|PROMPT_OR_OUTPUT|PROVIDER_BODY|CONVERSATION)_DO_NOT_LOG/)
  expect(warning).toHaveBeenCalledTimes(2)
})
