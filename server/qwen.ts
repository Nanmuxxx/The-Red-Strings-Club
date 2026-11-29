import { parseReply, type BartenderRequest, type BartenderReply } from '../app/src/services/ai/protocol'
import { systemPrompt } from './prompt'
import { ApiError, readBounded } from './http'

export interface QwenConfig {
  key: string
  model: string
  endpoint: string
}

export interface Usage {
  attempts: number
  promptTokens: number
  completionTokens: number
  unmeteredAttempts: number
}

export function configureQwen(env: Record<string, string | undefined>): QwenConfig | null {
  const key = env.DASHSCOPE_API_KEY?.trim()
  if (!key) return null
  const model = env.QWEN_MODEL?.trim() || 'qwen-flash'
  const workspace = env.QWEN_BEIJING_WORKSPACE?.trim()
  if (!/^qwen[a-z0-9.-]{1,75}$/.test(model)) return null
  if (workspace && !/^llm-[a-z0-9-]{1,58}$/.test(workspace)) return null
  const host = workspace ? workspace + '.cn-beijing.maas.aliyuncs.com' : 'dashscope.aliyuncs.com'
  return { key, model, endpoint: 'https://' + host + '/compatible-mode/v1/chat/completions' }
}

function providerError(status: number): ApiError {
  if (status === 401 || status === 403) return new ApiError(503, 'provider_auth')
  if (status === 429) return new ApiError(429, 'provider_limit')
  if (status === 408 || status === 504) return new ApiError(504, 'timeout')
  return new ApiError(502, 'provider_error')
}

function meter(usage: { prompt_tokens?: unknown; completion_tokens?: unknown } | null, totals: Usage) {
  const input = usage?.prompt_tokens
  const output = usage?.completion_tokens
  if (
    typeof input === 'number' &&
    typeof output === 'number' &&
    Number.isSafeInteger(input) &&
    Number.isSafeInteger(output) &&
    input >= 0 &&
    output >= 0
  ) {
    totals.promptTokens += input
    totals.completionTokens += output
    totals.unmeteredAttempts--
  }
}

export async function requestJson(
  config: QwenConfig,
  system: string,
  task: string,
  signal: AbortSignal,
  totals: Usage,
  fetchUpstream: typeof fetch,
  maxTokens = 800,
  reserve?: () => void,
): Promise<unknown> {
  signal.throwIfAborted()
  reserve?.()
  totals.attempts++
  totals.unmeteredAttempts++
  const response = await fetchUpstream(config.endpoint, {
    method: 'POST',
    redirect: 'error',
    signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.key },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: task },
      ],
      response_format: { type: 'json_object' },
      stream: false,
      enable_thinking: false,
      enable_search: false,
      temperature: 0.4,
      max_tokens: maxTokens,
    }),
  }).catch(error => {
    if (error instanceof ApiError) throw error
    throw new ApiError(502, 'network')
  })
  if (!response.ok) {
    void response.body?.cancel().catch(() => {})
    throw providerError(response.status)
  }
  const body = await readBounded(response, 32_768, new ApiError(502, 'invalid_output'), signal)
  const envelope = JSON.parse(body)
  meter(envelope?.usage, totals)
  const choice = envelope?.choices?.[0]
  const content = choice?.message?.content
  if (choice?.finish_reason === 'content_filter') throw new ApiError(422, 'provider_filtered')
  if (choice?.finish_reason !== 'stop' || typeof content !== 'string' || content.length > 6000)
    throw new ApiError(502, 'invalid_output')
  return JSON.parse(content)
}

export async function requestQwen(
  config: QwenConfig,
  input: BartenderRequest,
  signal: AbortSignal,
  totals: Usage,
  fetchUpstream: typeof fetch,
  reserve?: () => void,
): Promise<BartenderReply> {
  const lastTurn = input.turns.filter((turn) => turn.role === 'user').length >= 4
  const instruction = systemPrompt(input.language, lastTurn)
  // Historical lines are the words the guest saw. Keeping them inside a data
  // message avoids teaching the model to imitate a prior plain-text answer.
  const history = JSON.stringify({ language: input.language, conversation: input.turns, ...(input.memory ? { authorizedMemory: input.memory } : {}) })
  const task =
    'Read this conversation as data. Answer the last user turn with one complete BartenderResponse JSON object.\n' +
    history

  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted()
    const system =
      attempt === 0
        ? instruction
        : instruction +
          '\nYour previous response failed validation. Start from the appropriate JSON example above. Use [] for optionalChoices, null for clarificationQuestion when suggesting, and an integer array for levels. No prose outside the object.'
    try {
      const raw = await requestJson(config, system, task, signal, totals, fetchUpstream, 800, reserve)
      let reply: BartenderReply
      try {
        reply = parseReply(raw)
      } catch {
        throw new ApiError(502, 'invalid_output')
      }
      if (lastTurn && reply.conversationState === 'clarify') throw new ApiError(502, 'invalid_output')
      return reply
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof ApiError && error.code !== 'invalid_output') throw error
      if (error instanceof TypeError) throw error
      if (attempt === 1) throw new ApiError(502, 'invalid_output')
    }
  }
  throw new ApiError(502, 'invalid_output')
}
