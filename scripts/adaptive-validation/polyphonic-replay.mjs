// Re-evaluate accepted response shapes on recorded fictional stories; no upstream network access.
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'vite'

const live = new URL('../../docs/polyphonic/ai/live/', import.meta.url)
const read = name => JSON.parse(readFileSync(new URL(name,live),'utf8'))
const cases = read('../cases.json')
const vite=await createServer({configFile:false,envDir:false,logLevel:'error',appType:'custom',server:{middlewareMode:true,hmr:false}})
try {
  const {createBartender}=await vite.ssrLoadModule('/server/bartender.ts')
  const rows=[]
  for(const file of readdirSync(live).filter(name=>/^output-\d+\.json$/.test(name))){
    const packet=read(file)
    const id=packet.tag.slice(packet.tag.indexOf('-')+1)
    const input=cases.find(row=>row.id===id)
    const api=createBartender({DASHSCOPE_API_KEY:'offline-replay'},{fetchUpstream:async ()=>
      Response.json({choices:[{finish_reason:packet.finish,message:{content:packet.modelContent}}]})})
    const res=await api.handle(new Request('http://localhost/api/bartender',{method:'POST',headers:{
      'content-type':'application/json',accept:'application/json; cup-title=1; layers=1',
    },body:JSON.stringify({schemaVersion:'2.0',language:input.language,consent:true,
      requestId:'replay-'+packet.n,turns:[{role:'user',text:input.text}]})}))
    rows.push({n:packet.n,tag:packet.tag,status:res.status})
  }
  rows.sort((a,b)=>a.n-b.n)
  const accepted=rows.filter(row=>row.status===200)
  console.log(JSON.stringify({physicalCalls:0,packets:rows.length,accepted:accepted.length,
    turns:new Set(rows.map(row=>row.tag)).size,turnsWithUsablePacket:new Set(accepted.map(row=>row.tag)).size,rows},null,2))
} finally {await vite.close()}
