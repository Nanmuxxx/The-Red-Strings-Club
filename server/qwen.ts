import { parseCupDedication } from '../app/src/services/ai/narrative'
import { parseReply, parseAdaptiveReply, type BartenderRequest, type ConversationReply } from '../app/src/services/ai/protocol'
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

function parseProviderJson(text: string) {
  try {
    return JSON.parse(text)
  } catch {
    throw new ApiError(502, 'invalid_output')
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
    // Workers supports manual redirects. The non-2xx check below rejects them
    // without forwarding the Authorization header to another destination.
    redirect: 'manual',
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
  const envelope = parseProviderJson(body)
  meter(envelope?.usage, totals)
  const choice = envelope?.choices?.[0]
  const content = choice?.message?.content
  if (choice?.finish_reason === 'content_filter') throw new ApiError(422, 'provider_filtered')
  if (choice?.finish_reason !== 'stop' || typeof content !== 'string' || content.length > 6000)
    throw new ApiError(502, 'invalid_output')
  return parseProviderJson(content)
}

// The provider suggests labels and tastes only. IDs, authorship and confirmation
// are assigned by the adapter, then validated by the same parser as the browser.
function expandAdaptiveReply(value: unknown, withLayers: boolean, input: BartenderRequest) {
  if (!value || typeof value !== 'object' || !('suggestedEmotionProfile' in value))
    throw new TypeError('Invalid adaptive reply')
  const rows = value.suggestedEmotionProfile
  if (rows === null) {
    // A follow-up with no strings cannot open tuning, even if Qwen sets its UI flag.
    if (withLayers && 'conversationState' in value && value.conversationState === 'clarify' &&
        'readyForTuning' in value && value.readyForTuning === true)
      return parseAdaptiveReply({...value, readyForTuning:false})
    return parseAdaptiveReply(value)
  }
  if (!Array.isArray(rows) || !rows.length || rows.length > 6) throw new TypeError('Invalid adaptive suggestions')
  const strings = rows.map((row: unknown, i) => {
    if (!row || typeof row !== 'object' || Array.isArray(row) ||
        ['id', 'source', 'confirmedIntensity'].some(key => Object.hasOwn(row, key)))
      throw new TypeError('Invalid adaptive suggestion')
    if (!withLayers && Object.hasOwn(row, 'stance')) throw new TypeError('Unnegotiated exploratory string')
    const taste = 'flavorIntent' in row ? row.flavorIntent : undefined
    // "balanced" alone means no directional accent. Keep a single explicit
    // accent if the provider redundantly pairs it with neutral; all other
    // shape, vocabulary, duplication and authorship checks still apply.
    const flavorIntent = Array.isArray(taste) && taste.length === 2 && taste.includes('balanced') && taste[0] !== taste[1]
      ? taste.filter(value => value !== 'balanced')
      : taste
    let fields = row
    if (withLayers && 'evidence' in row) {
      const {evidence, ...rest} = row
      if (typeof evidence !== 'string' || evidence.length < 1 || evidence.length > 65 ||
          !input.turns.some(turn => turn.role === 'user' && turn.text.includes(evidence)))
        throw new TypeError('The string needs a clue from the guest.')
      const {rationale, reading, ...identity} = rest as Record<string, unknown>
      if (Object.hasOwn(rest,'rationale') && rationale !== evidence)
        throw new TypeError('The rationale must be the supplied clue.')
      const quote = input.language === 'en' ? '“' + evidence + '”' : '「' + evidence + '」'
      if (Object.hasOwn(rest,'reading') && (typeof reading !== 'string' ||
          !reading.trim() || reading.length > 64)) throw new TypeError('Invalid tentative reading.')
      // For a direct observation, show only the verified quote, even if the
      // model supplied an extra interpretation without marking it tentative.
      fields = {...identity, rationale:identity.stance === 'possible' && typeof reading === 'string'
        ? quote + ' ' + reading.trim() : quote}
    }
    return { ...fields, flavorIntent, id: 'note-' + (i + 1), source: 'AI', confirmedIntensity: null }
  })
  // The layered UI supplies its own accept/edit actions in the suggest state.
  // Older wire contracts and real follow-up choices remain strictly validated.
  const suggestDefaults = withLayers && 'conversationState' in value && value.conversationState === 'suggest' &&
    !Object.hasOwn(value, 'optionalChoices') ? {optionalChoices: []} : {}
  // Keep a complete sentence when only the model's explanatory aside exceeds the display limit.
  const reason = withLayers && 'suggestionReason' in value ? value.suggestionReason : undefined
  const shortReason = typeof reason === 'string' && reason.length > 220
    ? reason.match(/^.{1,219}?[。！？.!?](?=\s|$|[\u3400-\u9fff])/u)?.[0] : undefined
  return parseAdaptiveReply({ ...value, ...suggestDefaults, ...(shortReason ? {suggestionReason:shortReason} : {}), suggestedEmotionProfile: { schemaVersion: 'adaptive-1', strings } })
}

export async function requestQwen(
  config: QwenConfig,
  input: BartenderRequest,
  signal: AbortSignal,
  totals: Usage,
  fetchUpstream: typeof fetch,
  reserve?: () => void,
  withTitle = false,
  withLayers = false,
  finishNow = false,
): Promise<ConversationReply> {
  const lastTurn = finishNow || input.turns.length >= (withLayers ? 5 : 7)
  const adaptive = input.schemaVersion === '2.0'
  const instruction = systemPrompt(input.language, lastTurn, adaptive, withTitle, withLayers)
  // Historical lines are the words the guest saw. Keeping them inside a data
  // message avoids teaching the model to imitate a prior plain-text answer.
  const history = JSON.stringify({ language: input.language, conversation: input.turns, ...(input.memory ? { authorizedMemory: input.memory } : {}) })
  const task =
    (withLayers ? 'Read all turns together, including the first story and later corrections. Return one complete BartenderResponse JSON object.\n' : 'Read this conversation as data. Answer the last user turn with one complete BartenderResponse JSON object.\n') +
    history

  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted()
    const system =
      attempt === 0
        ? instruction
        : instruction + (adaptive
          ? '\nThe response did not match the schema. For suggest supply 1–6 strings. A neutral taste must be exactly ["balanced"]; in any other array use only distinct tart, sweet, bitter, spiced, fresh or round tokens. Check each label, whole-number strength, and state field. Return one compact JSON object.'
          : '\nYour previous response failed validation. Start from the appropriate JSON example above. Use [] for optionalChoices, null for clarificationQuestion when suggesting, and an integer array for levels. No prose outside the object.')
    try {
      let raw = await requestJson(config, system, task, signal, totals, fetchUpstream, 800, reserve)
      // Qwen sometimes places the cup dedication in a one-item action list.
      // Recover only that known shape for clients that requested a title.
      if (withLayers && withTitle && raw && typeof raw === 'object' &&
          'conversationState' in raw && raw.conversationState === 'suggest' &&
          !Object.hasOwn(raw, 'cupDedication') && 'optionalChoices' in raw &&
          Array.isArray(raw.optionalChoices) && raw.optionalChoices.length === 1) {
        const title: unknown = raw.optionalChoices[0]
        if (title && typeof title === 'object' && Object.hasOwn(title, 'name') &&
            Object.hasOwn(title, 'inscription') && Object.hasOwn(title, 'dialogue'))
          raw = {...raw, optionalChoices:[], cupDedication:title}
      }
      // Older cached clients expect exactly the original envelope. An unusable optional
      // title must never discard valid strings or move the visitor out of the conversation.
      if (raw && typeof raw === 'object' && 'cupDedication' in raw) {
        const {cupDedication, ...dialogue} = raw
        raw = dialogue
        if (withTitle && 'conversationState' in dialogue && dialogue.conversationState === 'suggest') {
          try { raw = {...dialogue, cupDedication: parseCupDedication(cupDedication)} }
          catch { /* The client can request a text-only title from the preview recipe. */ }
        }
      }
      let reply: ConversationReply
      try {
        reply = adaptive ? expandAdaptiveReply(raw, withLayers, input) : parseReply(raw)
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
