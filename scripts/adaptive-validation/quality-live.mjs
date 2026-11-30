// Explicit opt-in collector for the V0.9 owner grant. For no-cost grading use quality-replay.mjs.
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs'
import { randomUUID, createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer, loadEnv } from 'vite'

const [flag, envDir] = process.argv.slice(2)
if (flag !== '--live' || !envDir) throw Error('Requires --live and an explicitly authorized Beijing configuration directory.')
const rows = JSON.parse(readFileSync('docs/v09-quality/ai/stories.json','utf8'))
const repeats = ['B','D','13','21','23','28','29','33']
const primary = [...rows.map(row=>({row, trial:'first'})), ...repeats.map(id=>({row:rows.find(r=>r.id===id),trial:'repeat'}))]
if (primary.length !== 42 || primary.some(p=>!p.row)) throw Error('The approved story set has changed.')
const output = resolve('docs/v09-quality/ai/live-20261130')
const cap = 48, limit = 100_000 // millionths of a yuan
const amount = (input, completion) => input * 0.15 + completion * 1.5
const hash = text=>createHash('sha256').update(text).digest('hex')
const env = loadEnv('development',resolve(envDir),['DASHSCOPE_','QWEN_'])
const vite = await createServer({configFile:false,envDir:false,logLevel:'error',appType:'custom',server:{middlewareMode:true,hmr:false}})
try {
  const {createBartender} = await vite.ssrLoadModule('/server/bartender.ts')
  const {configureQwen} = await vite.ssrLoadModule('/server/qwen.ts')
  const {readBounded, ApiError} = await vite.ssrLoadModule('/server/http.ts')
  const config = configureQwen(env)
  if (!config || config.model !== 'qwen-flash' || !/^https:\/\/(?:dashscope\.aliyuncs\.com|llm-[a-z0-9-]+\.cn-beijing\.maas\.aliyuncs\.com)\/compatible-mode\/v1\/chat\/completions$/.test(config.endpoint)) throw Error('No authorized Beijing qwen-flash configuration.')
  // Exclusive directory, including in an interrupted process. No automatic resumption.
  mkdirSync(output, {mode:0o700})
  const ledger = join(output,'attempts.jsonl')
  const journal = event=>appendFileSync(ledger,JSON.stringify(event)+'\n',{flush:true})
  const save=(file,data)=>writeFileSync(join(output,file),JSON.stringify(data,null,2)+'\n',{flush:true})
  let attempts=0, charged=0, inputTotal=0, completionTotal=0, stopped=null
  let current, reservedForLater=0, turnStart=0, lastStart=0
  const callbacks=[]
  const budget={ get available(){return !stopped && attempts < cap-reservedForLater}, reserve(){
    if (!budget.available) throw new ApiError(429,'budget_unavailable')
  }}
  const upstream=async (url,init)=>{
    const payload=JSON.parse(init.body)
    const upperInput=Buffer.byteLength(init.body,'utf8')+512
    const maxCost=amount(upperInput,800)
    if (url!==config.endpoint || payload.model!=='qwen-flash' || payload.max_tokens!==800 || init.redirect!=='manual') throw Error('Unexpected dispatch configuration.')
    if (!budget.available || upperInput>128000 || charged+maxCost>limit) {
      stopped='preflight_cost_or_attempt_limit'
      throw new ApiError(429,'budget_unavailable')
    }
    attempts++
    const number=attempts, started=performance.now()
    journal({number,case:current.row.id,trial:current.trial,event:'dispatch',time:new Date().toISOString(),upperInput,maxYuan:maxCost/1e6})
    try {
      const res=await fetch(url,init)
      const headerMs=Math.round(performance.now()-started)
      const raw=await readBounded(res,32768,new ApiError(502,'invalid_output'),init.signal)
      const elapsedMs=Math.round(performance.now()-started)
      let envelope
      try {envelope=JSON.parse(raw)} catch {}
      const p=envelope?.usage?.prompt_tokens, c=envelope?.usage?.completion_tokens
      const metered=Number.isSafeInteger(p)&&p>=0&&Number.isSafeInteger(c)&&c>=0
      if (metered) {charged+=amount(p,c); inputTotal+=p; completionTotal+=c}
      else {charged+=maxCost;stopped='missing_meter'}
      if (!res.ok || (metered && (p>upperInput || c>800))) stopped='upstream_error_or_meter_out_of_bounds'
      const text=envelope?.choices?.[0]?.message?.content
      const result={number,case:current.row.id,trial:current.trial,status:res.status,headerMs,elapsedMs,
        input:p??null,output:c??null,model:envelope?.model??null,finish:envelope?.choices?.[0]?.finish_reason??null,
        systemSha256:hash(payload.messages[0].content),responseSha256:hash(raw)}
      if(res.ok) save('attempt-'+number+'.json',{...result,modelContent:typeof text==='string'?text:null})
      journal({...result,event:'response'})
      return new Response(raw,{status:res.status,headers:res.headers})
    } catch(error){
      stopped='interrupted_transport'
      journal({number,event:'transport_failure',reservedUpperYuan:maxCost/1e6})
      throw error
    }
  }
  const service=createBartender(env,{fetchUpstream:upstream,budget})
  async function send(job){
    // One simulated guest identity for the whole experiment. Stay below its 12 requests/minute window.
    await delay(Math.max(0,5100-(Date.now()-lastStart)))
    current=job; lastStart=Date.now(); turnStart=attempts
    const request={schemaVersion:'2.0',language:job.row.language,consent:true,requestId:randomUUID(),turns:job.row.turns}
    const res=await service.handle(new Request('http://localhost/api/bartender',{method:'POST',headers:{
      'content-type':'application/json',accept:'application/json; cup-title=1'},body:JSON.stringify(request)}))
    const result=await res.json()
    const record={id:job.row.id,trial:job.trial,turns:job.row.turns,status:res.status,
      source:res.headers.get('x-bartender-source'),attempts:Array.from({length:attempts-turnStart},(_,i)=>turnStart+i+1),reply:result}
    callbacks.push(record)
    if(!res.ok && ['timeout','provider_limit','provider_error','provider_auth','network','unconfigured','rate_limited'].includes(result.error?.code)) stopped=result.error.code
    save('manifest.json',{attempts,inputTotal,completionTotal,listPriceYuan:charged/1e6,stopped,callbacks})
    console.log(job.row.id,job.trial,res.status,result.conversationState??result.error?.code,attempts)
  }
  for (const [index,job] of primary.entries()) {
    if(stopped) break
    reservedForLater=primary.length-index-1
    await send(job)
  }
  reservedForLater=0
  // Real clarification probes use only these pre-authored answers from the fictional guests.
  const followups={B:'这杯想保留重逢的期待和那次拥抱的温柔。', D:'只想留下一个人散步时的安静。',
    E:'先留一点疲倦和期待，名字让我自己再改。', '21':'说不清就先留着吧，我想自己试试拨弦。',
    '29':'想记不用再等的轻松。','33':'只要一点好奇。'}
  const clarifications=callbacks.filter(r=>r.trial==='first' && r.reply.conversationState==='clarify' && followups[r.id])
  for (const record of clarifications){
    if(!budget.available)break
    const row=rows.find(r=>r.id===record.id)
    const turns=[...row.turns,{role:'isack',text:[record.reply.dialogue,record.reply.clarificationQuestion].filter(Boolean).join(' ')},
      {role:'user',text:followups[row.id]}]
    await send({row:{...row,turns},trial:'followup'})
  }
} finally {await vite.close()}
