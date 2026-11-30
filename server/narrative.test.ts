import { describe, expect, it, vi } from 'vitest'
import { createBartender } from './bartender'
import { recipes } from '../app/src/domain/mixology/library'
import { parseNamingInput } from './narrative'

const name = '玻璃窗边'
const prose = { name, flavor: '清亮的果香。', inscription: '窗边的座位还空着。', dialogue: '杯子放这儿了。' }
const endpoint = 'http://localhost:5184/api/bartender/narrative'
function sample() {
  const recipe = recipes.find(r => r.id === 'orange-soda')!
  return {
    consent: true, requestId: crypto.randomUUID(), recipe: recipe.id, summary: '',
    levels: [10, 0, 0, 0, 0, 0], lead: 'spark', adultConfirmed: false,
    lines: recipe.slots.map(s => ({ slotId: s.ingredientId, ingredientId: s.ingredientId, ml: s.ml })),
  }
}
function post(input: unknown) {
  return new Request(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) })
}
function fakeProvider(content: unknown) {
  const upstream = vi.fn<typeof fetch>(async () => Response.json({
    choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(content) } }],
    usage: { prompt_tokens: 12, completion_tokens: 10 },
  }))
  return { service: createBartender({ DASHSCOPE_API_KEY: 'unit-test-only' }, { fetchUpstream: upstream }), upstream }
}

describe('Isack receipt naming contract', () => {
  it('sends revalidated actual ingredients, derived flavor and the authorized summary in one bounded call', async () => {
    const { service, upstream } = fakeProvider(prose)
    const input = { ...sample(), summary: '一起谢幕的晚上。', story: 'unshared draft', estimated: { acidity: 100 } }
    const success = await service.handle(post(input))
    expect(success.status).toBe(200)
    expect(success.headers.get('X-Bartender-Source')).toBe('qwen')
    expect(await success.json()).toEqual(prose)
    expect(upstream).toHaveBeenCalledTimes(1)
    const request = JSON.parse(String(upstream.mock.calls[0][1]?.body))
    expect(request.max_tokens).toBe(320)
    const data = JSON.parse(request.messages[1].content)
    expect(data).toEqual(parseNamingInput(input).context)
    expect(data.storySummary).toBe(input.summary)
    expect(data.estimated.acidity).toBeLessThanOrEqual(1)
    expect(request.messages[1].content).not.toContain(input.story)
    expect(data.glass.map((part: { ml: number }) => part.ml)).toEqual(input.lines.map(part => part.ml))
    expect((await service.handle(post(input))).status).toBe(409)
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it('names the actual glass with only user-confirmed adaptive labels and strengths', async () => {
    const { levels, lead, ...base } = sample()
    const strings = [{labelZh: '别扭的关心', confirmedIntensity: 6}, {labelZh: '憋火', confirmedIntensity: 7}]
    const { service, upstream } = fakeProvider(prose)
    const res = await service.handle(post({...base, strings}))
    expect(res.status).toBe(200)
    const request = JSON.parse(String(upstream.mock.calls[0][1]?.body))
    expect(JSON.parse(request.messages[1].content).confirmed).toEqual({strings})
    for (const invalid of [[], [...strings, strings[0]], [{...strings[0], rationale: 'private detail'}],
      [{...strings[0], confirmedIntensity: 0}], [{...strings[0], confirmedIntensity: 9.5}]]) {
      expect((await service.handle(post({...base, requestId: crypto.randomUUID(), strings: invalid}))).status).toBe(400)
    }
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it('stops malformed or incomplete recipes and missing consent before the provider', async () => {
    const { service, upstream } = fakeProvider(prose)
    const input = sample()
    for (const patch of [
      { consent: false }, { levels:[0,0,0,0,0,0] }, { lead:'quiet' }, { recipe:'unknown' },
      { lines:[] }, { lines:[{...input.lines[0],ml:-1},input.lines[1]] },
      { lines:[{...input.lines[0],ingredientId:'gin'},input.lines[1]] },
      { lines:[{...input.lines[0],ml:1000},input.lines[1]] },
      { lines:[input.lines[0],input.lines[0]] },
    ]) {
      const reply = await service.handle(post({ ...input, ...patch }))
      expect(reply.status).toBe(400)
    }
    expect(upstream).not.toHaveBeenCalled()
  })

  it.each([
    ['empty message', () => Response.json({choices:[{finish_reason:'stop', message:{content:''}}]})],
    ['malformed envelope', () => new Response('{')],
  ] as const)('reports %s as invalid provider output and leaves the local name available', async (_reason, response) => {
    const upstream = vi.fn<typeof fetch>(async () => response())
    const api = createBartender({DASHSCOPE_API_KEY:'unit-test-only'}, {fetchUpstream:upstream})
    const result = await api.handle(post(sample()))
    expect(result.status).toBe(502)
    expect(await result.json()).toEqual({error:{code:'invalid_output'}})
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it.each([
    { ...prose, ingredients: [{ id:'gin',ml:50 }] },
    { ...prose, flavor:'加入五十毫升糖浆。' },
    { ...prose, inscription:'<script>unsafe markup</script>' },
    { ...prose, steps:['删除一个原料。'] },
    { ...prose, name:'x'.repeat(21) },
  ])('rejects invalid generated prose without a second paid request', async bad => {
    const { service, upstream } = fakeProvider(bad)
    const reply = await service.handle(post(sample()))
    expect(reply.status).toBe(502)
    expect(await reply.json()).toEqual({error:{code:'invalid_output'}})
    expect(upstream).toHaveBeenCalledTimes(1)
    expect(service.usage().attempts).toBe(1)
  })
})
