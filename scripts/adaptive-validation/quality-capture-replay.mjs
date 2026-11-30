// Re-run each independent, untouched raw model reply, with one recorded output per evaluation. This measures acceptance only, never an imagined model retry.
import {readFile} from 'node:fs/promises'
import {createServer} from 'vite'

const location = new URL('../../docs/v09-quality/ai/live-20261130/', import.meta.url)
const load = async name => JSON.parse(await readFile(new URL(name, location), 'utf8'))
const manifest = await load('manifest.json')
const vite = await createServer({configFile:false,envDir:false,logLevel:'error',appType:'custom',server:{middlewareMode:true,hmr:false}})
try {
  const {createBartender} = await vite.ssrLoadModule('/server/bartender.ts')
  const stories = JSON.parse(await readFile(new URL('../stories.json', location), 'utf8'))
  const results = []
  for (const item of manifest.callbacks) {
    for (const number of item.attempts) {
      const packet = await load('attempt-' + number + '.json')
      const turns = item.turns
      const language = stories.find(s=>s.id===item.id).language
      const service = createBartender({DASHSCOPE_API_KEY:'offline-only'}, {fetchUpstream: async () =>
        Response.json({choices:[{finish_reason:packet.finish,message:{content:packet.modelContent}}]})})
      const res = await service.handle(new Request('http://localhost/api/bartender',{method:'POST',
        headers:{'content-type':'application/json',accept:'application/json; cup-title=1'},
        body:JSON.stringify({schemaVersion:'2.0',consent:true,language,turns,requestId:'offline-'+number})}))
      const json = await res.json()
      results.push({number,id:item.id,trial:item.trial,primary:number===item.attempts[0],status:res.status,
        result:json.conversationState??json.error?.code})
    }
  }
  const rate = rows=>({accepted:rows.filter(r=>r.status===200).length,total:rows.length})
  const available = manifest.callbacks.filter(c=>results.some(r=>r.id===c.id && r.trial===c.trial && r.status===200)).length
  console.log(JSON.stringify({networkCalls:0,packets:rate(results),initialPackets:rate(results.filter(r=>r.primary)),
    callbacksWithAnyUsableCapturedPacket:available,results},null,2))
} finally {await vite.close()}
