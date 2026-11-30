import { describe, expect, it, vi } from 'vitest'
import { parseAdaptiveReply, parseRequest } from '../app/src/services/ai/protocol'
import { adaptiveStories } from '../tests/fixtures/adaptive-stories'
import { createBartender } from './bartender'
import { sessionBudget } from './session-budget'

const env = { DASHSCOPE_API_KEY: 'synthetic-upstream-only' }
function post(story: string, extension: Record<string, unknown> = {}) {
  return new Request('http://localhost/api/bartender', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({schemaVersion: '2.0', consent: true, language: 'zh', requestId: crypto.randomUUID(),
      turns: [{role: 'user', text: story}], ...extension}),
  })
}
function envelope(raw: unknown) {
  return Response.json({choices: [{finish_reason: 'stop', message: {content: JSON.stringify(raw)}}]})
}
const [first] = adaptiveStories
function compact(reply: typeof first.reply) {
  const strings = reply.suggestedEmotionProfile!.strings
  return {...reply, suggestedEmotionProfile: strings.map(({labelZh, labelEn, suggestedIntensity, rationale, flavorIntent}) =>
    ({labelZh, labelEn, suggestedIntensity, rationale, flavorIntent}))}
}

describe('adaptive conversation contract with authored upstream fixtures', () => {
  for (const {id, story, reply} of adaptiveStories) {
    it('A–G story ' + id + ' preserves its open labels and art directions', async () => {
      const server = createBartender(env, {budget: sessionBudget('1'), fetchUpstream: async (_url, init) => {
        const [system, user] = JSON.parse(String(init?.body)).messages
        expect(system.content).toContain('THIS experience')
        expect(system.content).not.toContain('Fixed order')
        expect(user.content).toContain(story)
        return envelope(compact(reply))
      }})
      const response = await server.handle(post(story))
      expect(response.status).toBe(200)
      expect(parseAdaptiveReply(await response.json())).toEqual(reply)
      expect(server.usage().attempts).toBe(1)
    })
  }
  it('preserves inert suggestion text and still rejects excessive choices or invalid taste IDs', async () => {
    const sample = compact(first.reply)
    const choices = ['先保留这份理解']
    async function check(raw: unknown) {
      const adapter = createBartender(env, {fetchUpstream: async () => envelope(raw)})
      return adapter.handle(post(first.story))
    }
    const reply = parseAdaptiveReply(await (await check({...sample,optionalChoices:choices})).json())
    expect(reply.optionalChoices).toEqual(choices)
    expect(reply.suggestedEmotionProfile).toEqual(first.reply.suggestedEmotionProfile)
    expect((await check({...sample,optionalChoices:Array(4).fill('a')})).status).toBe(502)
    expect((await check({...sample,optionalChoices:choices,suggestedEmotionProfile:[
      {...sample.suggestedEmotionProfile[0],flavorIntent:['淡']},
    ]})).status).toBe(502)
  })
  it('recovers a misplaced Qwen dedication only for a negotiated layered title', async () => {
    const sample = compact(first.reply)
    const title = {name:'余音', inscription:'最后一盏灯', dialogue:'给留在排练厅的你。'}
    async function deliver(choices:unknown[], accept:string) {
      const req = post(first.story)
      req.headers.set('Accept',accept)
      const server = createBartender(env,{fetchUpstream:async () => envelope({...sample,optionalChoices:choices})})
      return server.handle(req)
    }
    const accept = 'application/json; layers=1; cup-title=1'
    const response = await deliver([title],accept)
    expect(response.status).toBe(200)
    const reply = parseAdaptiveReply(await response.json())
    expect(reply.cupDedication).toEqual(title)
    expect(reply.optionalChoices).toEqual([])
    expect((await deliver([title],'application/json; layers=1')).status).toBe(502)
    expect((await deliver([{unexpected:true}],accept)).status).toBe(502)
    const invalidTitle = await deliver([{...title,dialogue:'加入朗姆酒'}],accept)
    expect(invalidTitle.status).toBe(200)
    expect(await invalidTitle.json()).not.toHaveProperty('cupDedication')
  })
  it('removes a single redundant neutral accent only at the upstream boundary', async () => {
    const sample = compact(first.reply)
    for (const [tokens, expected] of [
      [['round','balanced'], ['round']], [['balanced','fresh'], ['fresh']], [['balanced'], ['balanced']],
      [['balanced','alcohol'], null], [['balanced','balanced'], null], [['round','round'], null],
      [['balanced','round','fresh'], null],
    ] as const) {
      const adapter = createBartender(env, {fetchUpstream: async () => envelope({...sample,
        suggestedEmotionProfile: [{...sample.suggestedEmotionProfile[0], flavorIntent:tokens}]})})
      const res = await adapter.handle(post(first.story))
      expect(res.status).toBe(expected ? 200 : 502)
      if (expected) {
        expect(parseAdaptiveReply(await res.json()).suggestedEmotionProfile?.strings[0].flavorIntent).toEqual(expected)
        expect(adapter.usage().attempts).toBe(1)
      }
    }
  })
  it('negotiates exploratory rows independently of dedication, with ordinary rows still readable by old clients', async () => {
    const ordinary = compact(first.reply)
    const rows = ordinary.suggestedEmotionProfile
    const offered = {...ordinary, suggestedEmotionProfile: [rows[0], {...rows[1], stance:'possible'}]}
    async function deliver(accept: string, raw: unknown) {
      const req = post(first.story)
      req.headers.set('accept', accept)
      return createBartender(env, {fetchUpstream: async () => envelope(raw)}).handle(req)
    }
    const layered = await deliver('application/json; layers=1; cup-title=1', offered)
    expect(layered.status).toBe(200)
    const profile = parseAdaptiveReply(await layered.json()).suggestedEmotionProfile
    expect(profile?.strings[0]).not.toHaveProperty('stance')
    expect(profile?.strings[1]).toMatchObject({stance:'possible', confirmedIntensity:null})
    expect((await deliver('application/json; cup-title=1', offered)).status).toBe(502)
    expect((await deliver('application/json; cup-title=1', ordinary)).status).toBe(200)
    expect((await deliver('application/json; layers=1', {...ordinary, suggestedEmotionProfile:[{...rows[0],stance:'confirmed'}]})).status).toBe(502)
  })
  it('keeps valid layered replies when Qwen overexplains or marks a follow-up ready',async()=>{
    const sample = compact(first.reply)
    async function deliver(raw:unknown) {
      const req = post(first.story)
      req.headers.set('Accept','application/json; layers=1')
      return createBartender(env,{fetchUpstream:async()=>envelope(raw)}).handle(req)
    }
    const longReason = 'One moment stayed with you. ' + 'It mattered. '.repeat(20)
    const reading = await deliver({...sample,suggestionReason:longReason})
    expect(reading.status).toBe(200)
    expect((await reading.json()).suggestionReason).toBe('One moment stayed with you.')
    const followup = {...sample,conversationState:'clarify',suggestedEmotionProfile:null,
      suggestionReason:'',clarificationQuestion:'站台上发生了什么？',readyForTuning:true}
    const question = await deliver(followup)
    expect(question.status).toBe(200)
    expect((await question.json()).readyForTuning).toBe(false)
    expect((await deliver({...followup,clarificationQuestion:null})).status).toBe(502)
  })
  it('fills absent suggest actions only for negotiated layers and verifies an exact guest clue', async () => {
    const ordinary = compact(first.reply)
    const {optionalChoices: _actions, ...withoutActions} = ordinary
    const quote = '为她开心'
    const row = {...ordinary.suggestedEmotionProfile[0], stance:'possible', evidence:quote, rationale:quote}
    async function deliver(raw: unknown, accept = 'application/json; layers=1') {
      const request = post('我确实为她开心，也羡慕她。')
      request.headers.set('Accept', accept)
      return createBartender(env,{fetchUpstream:async () => envelope(raw)}).handle(request)
    }
    const candidate = {...withoutActions, suggestedEmotionProfile:[row]}
    const reply = await (await deliver(candidate)).json()
    expect(reply.optionalChoices).toEqual([])
    expect(reply.suggestedEmotionProfile.strings[0]).toMatchObject({stance:'possible',rationale:'「为她开心」'})
    expect(reply.suggestedEmotionProfile.strings[0]).not.toHaveProperty('evidence')
    expect((await deliver({...candidate, suggestedEmotionProfile:[{...row,evidence:'不属于这段故事'}]})).status).toBe(502)
    expect((await deliver({...candidate, suggestedEmotionProfile:[{...row,rationale:'想象中的动作'}]})).status).toBe(502)
    const {rationale: _old, ...clue} = row
    const reading = '或许既为对方高兴，也在意自己的成绩。'
    const withReading = {...candidate,suggestedEmotionProfile:[{...clue,reading}]}
    const layers = parseAdaptiveReply(await (await deliver(withReading)).json()).suggestedEmotionProfile!
    const {stance:_tentative, ...ordinaryClue} = clue
    const direct = await deliver({...candidate,suggestedEmotionProfile:[{...ordinaryClue,reading}]})
    expect(direct.status).toBe(200)
    const directRow = parseAdaptiveReply(await direct.json()).suggestedEmotionProfile!.strings[0]
    expect(directRow.rationale).toBe('「为她开心」')
    expect(directRow).not.toHaveProperty('stance')
    expect(layers.strings[0].rationale).toBe('「为她开心」 ' + reading)
    expect((await deliver({...withReading,suggestedEmotionProfile:[{...clue,reading:'a'.repeat(65)}]})).status).toBe(502)
    expect((await deliver({...withReading,suggestedEmotionProfile:[{...clue,evidence:'编造的动作',reading}]})).status).toBe(502)
    expect((await deliver(withoutActions,'application/json')).status).toBe(502)
    expect((await deliver({...candidate, optionalChoices:null})).status).toBe(502)
    const clarification = {...withoutActions,conversationState:'clarify', suggestedEmotionProfile:null,
      clarificationQuestion:'要先试拨吗？',suggestionReason:'',readyForTuning:false}
    expect((await deliver(clarification)).status).toBe(502)
  })
  it('advertises adaptive capability without a model call, and requires a valid consented story', async () => {
    const upstream = vi.fn()
    const server = createBartender(env, {fetchUpstream: upstream})
    const status = await server.handle(new Request('http://localhost/api/bartender/status'))
    expect(status.headers.get('X-Bartender-Strings')).toBe('adaptive-1')
    expect(status.headers.get('X-Bartender-Layers')).toBe('1')
    for (const request of [post(''), post(first.story, {consent: false}), post(first.story, {memory: {story: 'x'.repeat(181)}})]) {
      expect((await server.handle(request)).status).toBe(400)
    }
    const memory = {habit: '先闻一闻'}
    expect(parseRequest(await post(first.story, {memory}).json()).memory).toEqual(memory)
    expect(upstream).not.toHaveBeenCalled()
  })
  it('rejects a model trying to confirm or issue commands, duplicate labels and invalid tastes', async () => {
    const good = compact(first.reply)
    const [row] = good.suggestedEmotionProfile
    for (const rows of [[], Array(7).fill(row), [row, {...row, labelZh: '另一个名字'}],
      [{...row, id:'injected'}], [{...row, source:'USER'}], [{...row, confirmedIntensity: 10}], [{...row, setState:'pour'}],
      [{...row, flavorIntent:['alcohol']}], [{...row, suggestedIntensity:11}], [{...row, rationale:''}]]) {
      const upstream = vi.fn<typeof fetch>(async () => envelope({...good, suggestedEmotionProfile: rows}))
      const server = createBartender(env, {fetchUpstream: upstream, budget: sessionBudget('2')})
      const response = await server.handle(post(first.story))
      expect(response.status).toBe(502)
      expect(await response.json()).toEqual({error:{code:'invalid_output'}})
      expect(upstream).toHaveBeenCalledTimes(2)
    }
  })
  it('repairs output only inside the authorized attempt budget', async () => {
    const upstream = vi.fn<typeof fetch>(async () => envelope({bad:'prose'}))
    const server = createBartender(env, {fetchUpstream: upstream, budget: sessionBudget('1')})
    expect((await server.handle(post(first.story))).status).toBe(429)
    expect(upstream).toHaveBeenCalledTimes(1)
  })
  it('keeps safety replies in the negotiated protocol and sends nothing upstream', async () => {
    const upstream = vi.fn()
    const server = createBartender(env, {fetchUpstream: upstream})
    const response = await server.handle(post('我想自杀。'))
    expect(parseAdaptiveReply(await response.json())).toMatchObject({conversationState:'safety', suggestedEmotionProfile:null})
    expect(response.headers.get('X-Bartender-Source')).toBe('local-safety')
    expect(upstream).not.toHaveBeenCalled()
  })
})

it('layered listening stops at two questions, or when the guest explicitly finishes early', async () => {
  const clarify = {...compact(first.reply), conversationState:'clarify',clarificationQuestion:'哪个瞬间还留在心里？',
    suggestedEmotionProfile:null,readyForTuning:false,suggestionReason:''}
  for (const [answers, finish, mayAsk] of [[0,false,true],[1,false,true],[2,false,false],[1,true,false]] as const) {
    const turns = [{role:'user',text:first.story}]
    for(let i=0;i<answers;i++) turns.push({role:'isack',text:'哪个瞬间？'},{role:'user',text:'比分亮起的时候。'})
    const request = post(first.story,{turns})
    request.headers.set('Accept','application/json; layers=1'+(finish ? '; finish=1' : ''))
    let attempts = 0
    const adapter = createBartender(env,{fetchUpstream:async (_url,init) => {
      const system = JSON.parse(String(init?.body)).messages[0].content as string
      expect(system.includes('已是最后一轮')).toBe(!mayAsk)
      return envelope(++attempts === 1 ? clarify : compact(first.reply))
    }})
    const response = await adapter.handle(request)
    expect(response.status).toBe(200)
    expect((await response.json()).conversationState).toBe(mayAsk ? 'clarify' : 'suggest')
    expect(attempts).toBe(mayAsk ? 1 : 2)
  }
})
