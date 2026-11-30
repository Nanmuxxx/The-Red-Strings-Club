// Meter the evaluation only. The separate, local player budget is never loaded here.
import { randomUUID, createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer, loadEnv } from 'vite'

const [flag, envDir, phase, ...ids] = process.argv.slice(2)
if (flag !== '--live' || !envDir || !['pilot','final','checked'].includes(phase) || !ids.length)
  throw Error('An authorized evaluation requires --live, the Beijing configuration directory, phase and fictional case IDs.')
const root = resolve('docs/polyphonic/ai')
const results = join(root,'live')
mkdirSync(results,{recursive:true})
const read = name => JSON.parse(readFileSync(join(root,name),'utf8'))
const cases = read('cases.json')
const jobs = ids.map(id => cases.find(row=>row.id===id))
if (jobs.some(row=>!row) || new Set(ids).size !== ids.length) throw Error('Unknown or duplicate case.')
const cap = phase === 'pilot' ? 10 : 25
const hash = text => createHash('sha256').update(text).digest('hex')
const reserved = () => readdirSync(results).filter(name => /^dispatch-\d+\.json$/.test(name)).length
const write = (name,object) => writeFileSync(join(results,name),JSON.stringify(object,null,2)+'\n',{flag:'wx',flush:true})
const env = loadEnv('development',resolve(envDir),['DASHSCOPE_','QWEN_'])
const vite = await createServer({configFile:false,envDir:false,logLevel:'error',appType:'custom',server:{middlewareMode:true,hmr:false}})
try {
  const {createBartender} = await vite.ssrLoadModule('/server/bartender.ts')
  const {configureQwen} = await vite.ssrLoadModule('/server/qwen.ts')
  const {ApiError,readBounded} = await vite.ssrLoadModule('/server/http.ts')
  const config = configureQwen(env)
  if (!config || config.model!=='qwen-flash' || !/^https:\/\/(?:dashscope\.aliyuncs\.com|llm-[a-z0-9-]+\.cn-beijing\.maas\.aliyuncs\.com)\/compatible-mode\/v1\/chat\/completions$/.test(config.endpoint))
    throw Error('A Beijing qwen-flash configuration is required.')
  let current
  let delayUntil = 0
  let stopped = false
  const budget = {
    get available(){return !stopped && reserved() < cap},
    reserve(){if (!budget.available) throw new ApiError(429,'budget_unavailable')},
  }
  const upstream = async (url,init) => {
    const payload = JSON.parse(init.body)
    if (payload.model!==config.model || url!==config.endpoint || payload.max_tokens!==800 || init.redirect!=='manual') throw Error('Unexpected model request.')
    const n = reserved()+1
    if (!budget.available || n>cap) throw new ApiError(429,'budget_unavailable')
    const tag=phase+'-'+current.id
    const system = payload.messages[0].content
    const systemHash = hash(system)
    // wx + flush before fetch makes a concurrent run or crash charge the slot at most once.
    write('dispatch-'+n+'.json',{n,tag,systemHash,started:new Date().toISOString()})
    const start=performance.now()
    try {
      const res=await fetch(url,init)
      const headerMs=Math.round(performance.now()-start)
      const raw=await readBounded(res,32768,new ApiError(502,'invalid_output'),init.signal)
      const envelope=JSON.parse(raw)
      const usage=envelope.usage
      if (!res.ok || !Number.isSafeInteger(usage?.prompt_tokens) || !Number.isSafeInteger(usage?.completion_tokens) || usage.completion_tokens>800) stopped=true
      write('output-'+n+'.json',{n,tag,status:res.status,headerMs,elapsedMs:Math.round(performance.now()-start),model:envelope.model,usage,
        finish:envelope.choices?.[0]?.finish_reason,modelContent:envelope.choices?.[0]?.message?.content})
      return new Response(raw,{status:res.status,headers:res.headers})
    } catch(error) {
      stopped=true
      throw error
    }
  }
  const bartender=createBartender(env,{fetchUpstream:upstream,budget})
  for(const row of jobs){
    if (!budget.available) break
    await delay(Math.max(0,delayUntil-Date.now()))
    delayUntil=Date.now()+5050
    current=row
    const res=await bartender.handle(new Request('http://localhost/api/bartender',{method:'POST',
      headers:{'content-type':'application/json',accept:'application/json; cup-title=1; layers=1'},
      body:JSON.stringify({schemaVersion:'2.0',consent:true,requestId:randomUUID(),language:row.language,turns:[{role:'user',text:row.text}]})}))
    const reply=await res.json()
    write(phase+'-'+row.id+'.json',{case:row.id,phase,status:res.status,source:res.headers.get('X-Bartender-Source'),reply})
    console.log(phase,row.id,res.status,reply.conversationState??reply.error?.code,reserved())
  }
} finally {await vite.close()}
