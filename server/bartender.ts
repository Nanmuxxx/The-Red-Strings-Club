import { parseNamingInput, namingPrompt } from './narrative'
import { parseNarrative } from '../app/src/services/ai/narrative'
import { parseRequest, safetyMessage, safetyReply } from '../app/src/services/ai/protocol'
import { ApiError, readBounded } from './http'
import { configureQwen, requestJson, requestQwen, type Usage } from './qwen'

const minute = 60_000
type Window = { until: number; count: number }

function json(data: unknown, status = 200, headers?: Record<string, string>): Response {
  return Response.json(data, { status, headers: {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers,
  } })
}

export function createBartender(
  env: Record<string, string | undefined>,
  options: { webOrigin?: string; fetchUpstream?: typeof fetch; timeoutMs?: number; budget?: { readonly available: boolean; reserve(): void } } = {},
) {
  const config = configureQwen(env)
  const usage: Usage = { attempts: 0, promptTokens: 0, completionTokens: 0, unmeteredAttempts: 0 }
  const clients = new Map<string, Window>()
  const seen = new Map<string, number>()
  let globalWindow: Window = { until: 0, count: 0 }
  let active = 0

  function admit(client: string, now: number) {
    if (globalWindow.until <= now) globalWindow = { until: now + minute, count: 0 }
    if (globalWindow.count >= 48 || active >= 4) throw new ApiError(429, 'rate_limited')
    for (const [key, entry] of clients) if (entry.until <= now) clients.delete(key)
    const window = clients.get(client) ?? { until: now + minute, count: 0 }
    if (window.count >= 12) throw new ApiError(429, 'rate_limited')
    window.count++
    globalWindow.count++
    clients.set(client, window)
  }

  async function handle(request: Request, client = 'local'): Promise<Response> {
    const deadline = AbortSignal.timeout(options.timeoutMs ?? 25_000)
    const signal = AbortSignal.any([request.signal, deadline])
    let admitted = false
    try {
      const url = new URL(request.url)
      const origin = request.headers.get('origin')
      const boundClient = Boolean(options.webOrigin && origin === options.webOrigin)
      if (origin !== null && origin !== url.origin && !boundClient)
        throw new ApiError(403, 'origin_denied')
      if (request.headers.get('sec-fetch-site') === 'cross-site' && !boundClient) throw new ApiError(403, 'origin_denied')
      if (url.pathname === '/api/bartender/status') {
        if (request.method !== 'GET') throw new ApiError(405, 'method')
        const available = Boolean(config) && (options.budget?.available ?? true)
        return json({ available, provider: available ? 'qwen' : null }, 200, { 'X-Bartender-Strings': 'adaptive-1', 'X-Bartender-Layers': '1' })
      }
      const naming = url.pathname === '/api/bartender/narrative'
      if (!naming && url.pathname !== '/api/bartender') throw new ApiError(404, 'not_found')
      if (request.method !== 'POST') throw new ApiError(405, 'method')
      if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
        throw new ApiError(415, 'content_type')
      admit(client, Date.now())
      active++
      admitted = true
      let input: ReturnType<typeof parseRequest> | ReturnType<typeof parseNamingInput>
      try {
        const body = await readBounded(request, 16_384, new ApiError(413, 'body_too_large'), signal)
        input = naming ? parseNamingInput(JSON.parse(body)) : parseRequest(JSON.parse(body))
      } catch (error) {
        if (error instanceof ApiError) throw error
        throw new ApiError(400, 'invalid_request')
      }
      const now = Date.now()
      for (const [key, until] of seen) if (until <= now) seen.delete(key)
      const id = client + '/' + input.requestId
      if (seen.has(id)) throw new ApiError(409, 'duplicate')
      seen.set(id, now + minute)
      if ('context' in input) {
        if (!config) throw new ApiError(503, 'unconfigured')
        if (safetyReply(input.summary,'zh')) throw new ApiError(422,'provider_filtered')
        const raw = await requestJson(config,namingPrompt,JSON.stringify(input.context),signal,usage,options.fetchUpstream ?? fetch,320,options.budget?.reserve)
        signal.throwIfAborted()
        let prose
        try { prose = parseNarrative(raw) } catch { throw new ApiError(502,'invalid_output') }
        return json(prose,200,{'X-Bartender-Source':'qwen'})
      }
      // No story persistence. A known acute-risk turn stays protected throughout its conversation.
      for (const turn of input.turns) {
        if (turn.role !== 'user') continue
        const safety = safetyReply(turn.text, input.language)
        if (safety) return json({ ...safety, schemaVersion: input.schemaVersion === '2.0' ? '2.0' : '1.0' }, 200, { 'X-Bartender-Source': 'local-safety' })
      }
      if (!config) throw new ApiError(503, 'unconfigured')
      const media = (request.headers.get('Accept') ?? '').toLowerCase().split(',').map(item => item.trim().split(/\s*;\s*/))
      const jsonMedia = media.find(([type]) => type === 'application/json')
      const withTitle = !input.memory && jsonMedia?.includes('cup-title=1') === true
      const withLayers = input.schemaVersion === '2.0' && jsonMedia?.includes('layers=1') === true
      const reply = await requestQwen(config, input, signal, usage, options.fetchUpstream ?? fetch, options.budget?.reserve, withTitle, withLayers, withLayers && jsonMedia?.includes('finish=1') === true)
      signal.throwIfAborted()
      if (reply.conversationState === 'safety')
        return json({ ...safetyMessage(input.language), schemaVersion: reply.schemaVersion }, 200, { 'X-Bartender-Source': 'local-safety' })
      return json(reply, 200, { 'X-Bartender-Source': 'qwen' })
    } catch (error) {
      let failure = error instanceof ApiError ? error : new ApiError(502, 'network')
      if (deadline.aborted) failure = new ApiError(504, 'timeout')
      if (request.signal.aborted) failure = new ApiError(499, 'cancelled')
      return json({ error: { code: failure.code } }, failure.status)
    } finally {
      if (admitted) active--
    }
  }

  return { handle, usage: () => ({ ...usage }) }
}
