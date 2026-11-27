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
  if (typeof input === 'number' && typeof output === 'number' &&
      Number.isSafeInteger(input) && Number.isSafeInteger(output) && input >= 0 && output >= 0) {
    totals.promptTokens += input
    totals.completionTokens += output
    totals.unmeteredAttempts--
  }
}

export async function requestQwen(
  config: QwenConfig, input: BartenderRequest, signal: AbortSignal,
  totals: Usage, fetchUpstream: typeof fetch,
): Promise<BartenderReply> {
  const lastTurn = input.turns.filter(turn => turn.role === 'user').length >= 4
  const instruction = systemPrompt(input.language, lastTurn)
  const history = input.turns.map(turn => ({
    role: turn.role === 'isack' ? 'assistant' : 'user', content: turn.text,
  }))

  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted()
    const system = attempt === 0 ? instruction :
      instruction + '\nRegenerate a complete JSON object. Check all fields, lengths and state invariants.'
    totals.attempts++
    totals.unmeteredAttempts++
    const response = await fetchUpstream(config.endpoint, {
      method: 'POST', redirect: 'error', signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.key },
      body: JSON.stringify({
        model: config.model, messages: [{ role: 'system', content: system }, ...history],
        response_format: { type: 'json_object' }, stream: false, enable_thinking: false,
        enable_search: false, max_tokens: 800,
      }),
    })
    if (!response.ok) {
      void response.body?.cancel().catch(() => {})
      throw providerError(response.status)
    }
    try {
      const body = await readBounded(response, 32_768, new ApiError(502, 'invalid_output'), signal)
      const envelope = JSON.parse(body)
      meter(envelope?.usage, totals)
      const choice = envelope?.choices?.[0]
      const content = choice?.message?.content
      if (choice?.finish_reason === 'content_filter') throw new ApiError(422, 'provider_filtered')
      if (choice?.finish_reason !== 'stop' || typeof content !== 'string' || content.length > 6000)
        throw new ApiError(502, 'invalid_output')
      const reply = parseReply(JSON.parse(content))
      if (lastTurn && reply.conversationState === 'clarify') throw new ApiError(502, 'invalid_output')
      return reply
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof ApiError && error.code === 'provider_filtered') throw error
      if (attempt === 1) throw new ApiError(502, 'invalid_output')
    }
  }
  throw new ApiError(502, 'invalid_output')
}
