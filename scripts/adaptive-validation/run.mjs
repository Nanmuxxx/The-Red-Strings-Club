// Run from the repository root. The default is an isolated synthetic dry run.
import { appendFileSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { parseArgs } from 'node:util'
import { createServer, loadEnv } from 'vite'
import { summarizeQuality } from './quality.mjs'
import { cases, followUp } from './cases.mjs'

const {values} = parseArgs({options:{
  live:{type:'boolean', default:false}, attempts:{type:'string'}, 'run-id':{type:'string'}, 'env-dir':{type:'string'}, 'film-url':{type:'string'},
}})
const live = values.live
const cap = Number(values.attempts ?? (live ? 0 : 9))
if (!Number.isInteger(cap) || cap < 1 || cap > 9) throw Error('Supply an authorized physical-attempt cap from 1 to 9.')
const runId = values['run-id'] || (live ? '' : 'dry-' + randomUUID())
if (!/^[a-zA-Z0-9_-]{1,80}$/.test(runId)) throw Error('A distinct run ID is required.')
const cwd = process.cwd()
const output = resolve(cwd, 'output/adaptive-validation', live ? 'live' : 'fixture', runId)
const source = live ? 'live:qwen-flash' : 'fixture:dry-run'
const server = await createServer({logLevel:'error',configFile:false, root:cwd, envDir:false, server:{middlewareMode:true, hmr:false}, appType:'custom'})
const atomic = (name, value) => {
  const target = join(output, name)
  writeFileSync(target + '.tmp', JSON.stringify(value, null, 2) + '\n', {flush:true, mode:0o600})
  renameSync(target + '.tmp', target)
}
const hash = text => createHash('sha256').update(text).digest('hex')

let film
try {
  const {createBartender} = await server.ssrLoadModule('/server/bartender.ts')
  const {configureQwen} = await server.ssrLoadModule('/server/qwen.ts')
  const {parseAdaptiveReply} = await server.ssrLoadModule('/app/src/services/ai/protocol.ts')
  const {ApiError, readBounded} = await server.ssrLoadModule('/server/http.ts')
  // Match the production Vite server's dotenv prefixes and development mode.
  const env = live ? loadEnv('development', resolve(values['env-dir'] ?? cwd), ['DASHSCOPE_', 'QWEN_', 'BARTENDER_'])
    : {DASHSCOPE_API_KEY:'unused-dry-transport'}
  const config = configureQwen(env)
  if (!config || config.model !== 'qwen-flash') throw Error('The authorized project configuration must resolve to qwen-flash.')
  const hostname = new URL(config.endpoint).hostname
  if (hostname !== 'dashscope.aliyuncs.com' && !/^llm-[a-z0-9-]+\.cn-beijing\.maas\.aliyuncs\.com$/.test(hostname))
    throw Error('The configured endpoint is outside the Beijing deployment.')
  const dispatch = live ? fetch : (await import('./dry-upstream.mjs')).dryUpstream()

  mkdirSync(resolve(output, '..'), {recursive:true})
  // Exclusive even for concurrent invocations. Never reuse/replenish an interrupted grant.
  mkdirSync(output, {mode:0o700})
  let attempt = 0
  let reservedForLater = 0
  let currentCase, requestId
  const journal = event => appendFileSync(join(output, 'attempts.jsonl'), JSON.stringify({
    at:new Date().toISOString(), caseId:currentCase, requestId, attempt, source, ...event,
  }) + '\n', {flush:true, mode:0o600})
  const budget = {
    get available() { return attempt < cap - reservedForLater },
    reserve() {
      if (!budget.available) throw new ApiError(429, 'budget_unavailable')
      attempt++
      // Flush before dispatch. After an abrupt exit this attempt is conservatively spent.
      journal({event:'reserved'})
    },
  }
  const upstream = async (url, init) => {
    const started = performance.now()
    try {
      if (url !== config.endpoint) throw Error('Endpoint mismatch')
      // Even a byte-per-token upper estimate plus framing stays below 30,000 input tokens.
      // Nine such requests at Beijing list price and 800 output tokens cost <= CNY 0.0513.
      if (Buffer.byteLength(init.body) > 29000 || JSON.parse(init.body).max_tokens > 800)
        throw new Error('Request exceeds the authorized per-call bound')
      const response = await dispatch(url, init)
      const status = response.status
      // Capture only bounded model output for these synthetic inputs, never request headers.
      const raw = await readBounded(response, 32768, new ApiError(502, 'invalid_output'), init.signal)
      let parsed
      try { parsed = JSON.parse(raw) } catch { /* Digest identifies malformed envelopes. */ }
      const usage = parsed?.usage
      const tokens = n => Number.isSafeInteger(n) && n >= 0 ? n : null
      const meta = {
        status, elapsedMs:Math.round(performance.now() - started), responseSha256:hash(raw),
        requestIdFromProvider:response.headers.get('x-request-id')?.slice(0,128) ?? null,
        promptTokens:tokens(usage?.prompt_tokens), completionTokens:tokens(usage?.completion_tokens),
        finishReason:parsed?.choices?.[0]?.finish_reason ?? null, responseModel:parsed?.model ?? null,
      }
      const modelContent = parsed?.choices?.[0]?.message?.content
      // Keep the model's exact text on successful HTTP exchanges, including invalid
      // schema output rejected by the real adapter. Provider error bodies can contain
      // service details, so record only the status and digest for those.
      if (response.ok && typeof modelContent === 'string')
        atomic('attempt-' + attempt + '-model.json', {source, currentCase, requestId, attempt, ...meta, modelContent})
      journal({event:'response', ...meta})
      return new Response(raw, {status, headers:response.headers})
    } catch (error) {
      journal({event:'transport_failure', elapsedMs:Math.round(performance.now()-started),
        reason:init.signal.aborted ? 'aborted_or_timed_out' : 'transport_or_read_error'})
      throw error
    }
  }
  const api = createBartender(env, {budget, fetchUpstream:upstream})
  if (values['film-url']) film = await (await import('./film.mjs')).openFilm(values['film-url'],output,api)
  const records = cases.map(({id, story}) => ({id, story, source, turns:[], finalReply:null, outcome:'pending'}))
  const manifest = {runId, source, cap, startedAt:new Date().toISOString(),
    model:live ? config.model : null, provider:live ? 'Alibaba Cloud DashScope, Beijing' : 'in-process dry transport',
    completionLimitPerAttempt:800, maxClarificationsPerCase:1,
    paidAttempts:0, reserved:0, usage:api.usage(), outcomes:{}, completed:false}
  const persist = () => {
    manifest.usage = api.usage()
    manifest.reserved = attempt
    manifest.paidAttempts = live ? attempt : 0
    manifest.outcomes = Object.fromEntries(records.map(r => [r.id, r.outcome]))
    atomic('manifest.json', manifest)
  }
  for (const r of records) atomic('case-' + r.id + '.json', r)
  persist()
  let stop = false
  async function turn(record, turns) {
    currentCase = record.id
    requestId = randomUUID()
    if (!budget.available || stop) {
      record.outcome = stop ? 'provider_unavailable' : 'budget_unavailable'
      atomic('case-' + record.id + '.json', record)
      persist()
      return
    }
    let request = {schemaVersion:'2.0', consent:true, language:'zh', requestId, turns}
    const before = attempt
    const send = input => {
      requestId = input.requestId
      return api.handle(new Request('http://localhost/api/bartender', {
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),
      }))
    }
    const filmed = film && ['A','B'].includes(record.id)
    let response
    if (filmed) ({request,response}=await film.exchange(record,turns,send))
    else response=await send(request)
    const body = await response.json()
    const item = {request, status:response.status, attemptNumbers:Array.from({length:attempt-before}, (_, i) => before+i+1),
      sourceHeader:response.headers.get('X-Bartender-Source'),reply:null}
    if (response.ok) {
      item.reply = parseAdaptiveReply(body)
      if (item.reply.conversationState === 'suggest' && item.sourceHeader === 'qwen') record.finalReply = item.reply
      record.outcome = item.reply.conversationState
    } else {
      item.error = body.error?.code || 'http_failure'
      record.outcome = item.error
      if (['provider_auth', 'provider_limit', 'unconfigured', 'network', 'timeout', 'provider_error'].includes(item.error)) stop = true
    }
    record.turns.push(item)
    atomic('case-' + record.id + '.json', record)
    persist()
    if (filmed && record.outcome !== 'clarify') {
      // A media capture failure must never cause a second upstream request.
      try { await film.finish(record) }
      catch (error) { atomic('film-'+record.id+'-error.json',{message:String(error)}) }
    }
  }
  // Reserve one first attempt for every still-unseen story the cap can cover.
  const firstPass = records.slice(0, cap)
  for (const [i, record] of firstPass.entries()) {
    reservedForLater = firstPass.length - i - 1
    await turn(record, [{role:'user', text:record.story}])
  }
  reservedForLater = 0
  for (const record of records) {
    if (record.outcome === 'pending') await turn(record, [{role:'user', text:record.story}])
    if (record.outcome !== 'clarify') continue
    const previous = record.turns[0].reply
    const observation = previous.dialogue.match(/[^。！？.!?]+[。！？.!?]*|[。！？.!?]+/gu)
      ?.filter(sentence => !/[?？]/u.test(sentence)).join('').trim()
    await turn(record, [{role:'user',text:record.story},
      {role:'isack',text:[observation, previous.clarificationQuestion].filter(Boolean).join(' ')},
      {role:'user',text:followUp}])
  }
  atomic('quality-inventory.json', summarizeQuality(records))
  manifest.completed = true
  manifest.finishedAt = new Date().toISOString()
  persist()
  if (manifest.usage.attempts !== attempt) throw Error('Reserved and attempted counts disagree; inspect attempts.jsonl.')
  console.log(JSON.stringify({output, ...manifest}, null, 2))
  if (records.some(r => !r.finalReply)) process.exitCode = 2
} finally {
  await film?.close()
  await server.close()
}
