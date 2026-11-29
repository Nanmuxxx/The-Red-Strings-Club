import { describe, expect, it, vi } from 'vitest'
import { createBartender } from './bartender'
import { configureQwen } from './qwen'

const origin = 'http://localhost:5173'
const env = { DASHSCOPE_API_KEY: 'contract-test-only' }
const turns = [
  { role: 'user', text: 'After rehearsal, the only sound left was the fan.' },
  { role: 'isack', text: 'Which sound should stay?' },
  { role: 'user', text: 'I want to keep the quiet.' },
]
const input = () => ({ schemaVersion: '1.0', language: 'en', requestId: crypto.randomUUID(), consent: true, turns })
function post(data: unknown = input(), init: RequestInit = {}) {
  return new Request(origin + '/api/bartender', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(data), ...init,
  })
}
const suggestion = {
  schemaVersion: '1.0', dialogue: 'We can leave the fan running.', conversationState: 'suggest',
  storySummary: 'The guest wants to keep a quiet moment.', observedEmotions: [],
  suggestedEmotionProfile: { source: 'suggested', lead: 'rain', levels: [0, 7, 0, 0, 4, 0] },
  suggestionReason: 'Room for a little relief after rehearsal.', clarificationQuestion: null,
  readyForTuning: true, optionalChoices: [],
}
function qwen(content: unknown = suggestion, reason = 'stop') {
  return Response.json({
    choices: [{ finish_reason: reason, message: { content: JSON.stringify(content) } }],
    usage: { prompt_tokens: 30, completion_tokens: 40 },
  })
}

describe('same-origin bartender and Qwen adapter (fabricated upstream)', () => {
  it('reports only configuration, with no readiness probe or credential disclosure', async () => {
    const upstream = vi.fn()
    const status = new Request(origin + '/api/bartender/status')
    for (const [config, available] of [[{}, false], [env, true]] as const) {
      const server = createBartender(config, { fetchUpstream: upstream })
      expect(await (await server.handle(status)).json()).toEqual({ available, provider: available ? 'qwen' : null })
    }
    expect(upstream).not.toHaveBeenCalled()
  })

  it('maps the full role history to a bounded, non-streaming Beijing chat completion', async () => {
    const upstream = vi.fn<typeof fetch>(async () => qwen())
    const server = createBartender(env, { fetchUpstream: upstream })
    const res = await server.handle(post())
    expect(res.headers.get('x-bartender-source')).toBe('qwen')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual(suggestion)
    const [endpoint, init] = upstream.mock.calls[0]
    expect(endpoint).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions')
    expect(init?.redirect).toBe('manual')
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer contract-test-only')
    const payload = JSON.parse(String(init?.body))
    expect(payload).toMatchObject({ model: 'qwen-flash', stream: false, enable_thinking: false,
      enable_search: false, max_tokens: 800, response_format: { type: 'json_object' } })
    expect(payload.messages[0].role).toBe('system')
    expect(payload.messages).toHaveLength(2)
    expect(payload.messages[1].role).toBe('user')
    expect(JSON.parse(payload.messages[1].content.split('\n').slice(1).join('\n'))).toEqual({ language: 'en', conversation: turns })
    expect(server.usage()).toEqual({ attempts: 1, promptTokens: 30, completionTokens: 40, unmeteredAttempts: 0 })
  })

  it('only delivers a valid title to a title-aware client and preserves the strings if its title is malformed', async () => {
    const cupDedication = {name:'灯影',inscription:'窗边的灯还亮着。',dialogue:'这一杯给你。'}
    for (const [requested,title,expected] of [
      [false,cupDedication,undefined],
      [true,cupDedication,cupDedication],
      [true,{...cupDedication,name:'添加果汁'},undefined],
    ] as const) {
      const upstream = vi.fn<typeof fetch>(async () => qwen({...suggestion,cupDedication:title}))
      const req = post()
      if (requested) req.headers.set('Accept','application/json; cup-title=1')
      const res = await createBartender(env,{fetchUpstream:upstream}).handle(req)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.cupDedication).toEqual(expected)
      expect(body.suggestedEmotionProfile).toEqual(suggestion.suggestedEmotionProfile)
      expect(upstream).toHaveBeenCalledTimes(1)
    }
  })

  it('can change model and workspace while pinning host, path and protocol', () => {
    expect(configureQwen({ ...env, QWEN_BEIJING_WORKSPACE: 'llm-demo', QWEN_MODEL: 'qwen-flash-2025-07-28' }))
      .toMatchObject({ model: 'qwen-flash-2025-07-28', endpoint: 'https://llm-demo.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions' })
    expect(configureQwen({ ...env, QWEN_BEIJING_WORKSPACE: 'invalid/name' })).toBeNull()
  })

  it('rejects foreign origins, oversized chunked bodies, missing consent, and non-JSON media', async () => {
    const upstream = vi.fn()
    const server = createBartender(env, { fetchUpstream: upstream })
    expect((await server.handle(post(input(), { headers: { origin: 'https://other.example' } }))).status).toBe(403)
    expect((await server.handle(post('x'.repeat(17_000)))).status).toBe(413)
    expect((await server.handle(post({ ...input(), consent: false }))).status).toBe(400)
    expect((await server.handle(post(input(), { headers: { 'Content-Type': 'text/plain' } }))).status).toBe(415)
    expect(upstream).not.toHaveBeenCalled()
  })

  it('does not substitute a fixture when a key is missing', async () => {
    const res = await createBartender({}).handle(post())
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: { code: 'unconfigured' } })
  })

  it('screens prior user turns for immediate risk before transmitting a story', async () => {
    const upstream = vi.fn()
    const server = createBartender(env, { fetchUpstream: upstream })
    const res = await server.handle(post({ ...input(), turns: [{role:'user',text:'I want to hurt myself'}, ...turns.slice(1)] }))
    expect(res.headers.get('x-bartender-source')).toBe('local-safety')
    expect(await res.json()).toMatchObject({ conversationState:'safety', suggestedEmotionProfile:null })
    expect(upstream).not.toHaveBeenCalled()
  })

  it('returns fixed local wording when the model signals previously unrecognized danger', async () => {
    const classified = { ...suggestion, conversationState:'safety', storySummary:'', dialogue:'opaque model text',
      readyForTuning:false, suggestedEmotionProfile:null, suggestionReason:'' }
    const res = await createBartender(env, { fetchUpstream: async () => qwen(classified) }).handle(post())
    expect(res.headers.get('x-bartender-source')).toBe('local-safety')
    const reply = await res.json()
    expect(reply.conversationState).toBe('safety')
    expect(reply.dialogue).not.toBe(classified.dialogue)
    expect(reply.suggestedEmotionProfile).toBeNull()
  })

  it('repairs a bad profile once, discards invalid text and meters both attempts', async () => {
    const upstream = vi.fn<typeof fetch>().mockResolvedValueOnce(qwen({bad:'sensitive model echo'})).mockResolvedValueOnce(qwen())
    const server = createBartender(env, { fetchUpstream: upstream })
    expect((await server.handle(post())).status).toBe(200)
    expect(String(upstream.mock.calls[1][1]?.body)).not.toContain('sensitive model echo')
    expect(server.usage()).toEqual({ attempts: 2, promptTokens: 60, completionTokens: 80, unmeteredAttempts: 0 })
  })

  it('rejects persistent invalid JSON, truncation and oversized response streams', async () => {
    for (const bad of [() => new Response('{'), () => qwen(suggestion, 'length'), () => new Response('a'.repeat(33_000))]) {
      const upstream = vi.fn<typeof fetch>(async () => bad())
      const res = await createBartender(env, { fetchUpstream: upstream }).handle(post())
      expect(res.status).toBe(502)
      expect(await res.json()).toEqual({ error: { code:'invalid_output' } })
      expect(upstream).toHaveBeenCalledTimes(2)
    }
  })

  it('ends clarification after three follow-ups', async () => {
    const clarification = { ...suggestion, conversationState:'clarify', clarificationQuestion:'What else?',
      readyForTuning:false, suggestedEmotionProfile:null, suggestionReason:'' }
    const upstream = vi.fn<typeof fetch>(async () => qwen(clarification))
    const res = await createBartender(env, { fetchUpstream: upstream }).handle(post({
      ...input(), turns: [...turns, ...turns.slice(1), ...turns.slice(1)],
    }))
    expect(await res.json()).toEqual({ error:{code:'invalid_output'} })
    expect(upstream).toHaveBeenCalledTimes(2)
  })

  it.each([[302,'provider_error'],[401,'provider_auth'],[429,'provider_limit'],[500,'provider_error'],[504,'timeout']])(
    'classifies HTTP %s without echoing upstream errors or retrying', async (status, code) => {
      const upstream = vi.fn<typeof fetch>(async () => new Response('private user quote', { status: Number(status) }))
      const res = await createBartender(env, { fetchUpstream: upstream }).handle(post())
      expect(await res.json()).toEqual({ error:{code} })
      expect(upstream).toHaveBeenCalledTimes(1)
    },
  )

  it('returns a scrubbed transport error', async () => {
    const upstream = vi.fn<typeof fetch>(async () => { throw Error('private user quote') })
    const res = await createBartender(env, { fetchUpstream: upstream }).handle(post())
    expect(await res.json()).toEqual({error:{code:'network'}})
  })

  it('cancels a stalled upstream body and releases concurrency', async () => {
    const controller = new AbortController()
    const cancelled = vi.fn()
    const upstream = vi.fn<typeof fetch>(async () => new Response(new ReadableStream({ cancel:cancelled })))
    const server = createBartender(env, { fetchUpstream: upstream })
    const result = server.handle(post(input(), {signal:controller.signal}))
    await vi.waitFor(() => expect(upstream).toHaveBeenCalledTimes(1))
    controller.abort()
    expect((await result).status).toBe(499)
    expect(cancelled).toHaveBeenCalled()
    upstream.mockImplementationOnce(async () => qwen())
    expect((await server.handle(post())).status).toBe(200)
  })

  it('enforces an end-to-end deadline without a second billable call', async () => {
    const upstream = vi.fn<typeof fetch>(async () => new Response(new ReadableStream()))
    const res = await createBartender(env, { fetchUpstream: upstream, timeoutMs:25 }).handle(post())
    expect(await res.json()).toEqual({ error:{code:'timeout'} })
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it('deduplicates in-flight and completed request IDs without caching conversations', async () => {
    let complete!: (reply: Response) => void
    const upstream = vi.fn<typeof fetch>(() => new Promise(resolve => { complete = resolve }))
    const server = createBartender(env, { fetchUpstream: upstream })
    const data = input()
    const first = server.handle(post(data))
    await vi.waitFor(() => expect(upstream).toHaveBeenCalledTimes(1))
    expect((await server.handle(post(data))).status).toBe(409)
    complete(qwen())
    expect((await first).status).toBe(200)
    expect((await server.handle(post(data))).status).toBe(409)
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it('bounds concurrent requests across clients', async () => {
    const upstream = vi.fn<typeof fetch>(async () => new Response(new ReadableStream()))
    const server = createBartender(env, { fetchUpstream: upstream })
    const controller = new AbortController()
    const pending = Array.from({length:4}, (_, i) => server.handle(post(input(), {signal:controller.signal}), String(i)))
    await vi.waitFor(() => expect(upstream).toHaveBeenCalledTimes(4))
    expect((await server.handle(post(), 'another')).status).toBe(429)
    controller.abort()
    expect((await Promise.all(pending)).map(reply => reply.status)).toEqual([499,499,499,499])
  })

  it('enforces a bounded caller window and admits another client', async () => {
    const upstream = vi.fn<typeof fetch>(async () => qwen())
    const server = createBartender(env, { fetchUpstream: upstream })
    for (let index = 0; index < 12; index++) expect((await server.handle(post(), 'a')).status).toBe(200)
    expect((await server.handle(post(), 'a')).status).toBe(429)
    expect((await server.handle(post(), 'b')).status).toBe(200)
    expect(upstream).toHaveBeenCalledTimes(13)
  })
})
