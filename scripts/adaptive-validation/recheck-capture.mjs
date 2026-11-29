// Use immutable recorded model text with the same application adapter and real game.
// There is no live fetch implementation or provider credential on this path.
import {resolve,join} from 'node:path'
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {openFilm} from './film.mjs'

const [capture,destination,origin] = process.argv.slice(2)
if (!capture || !destination || !origin) throw Error('Supply capture directory, new output directory and loopback preview URL.')
const out = resolve(destination)
await mkdir(out,{recursive:false})
const read = async path=>JSON.parse(await readFile(path,'utf8'))
const raw = await Promise.all((await readdir(capture)).filter(f=>/^attempt-\d+-model.json$/.test(f)).map(f=>read(join(capture,f))))
raw.sort((a,b)=>a.attempt-b.attempt)
const server = await createServer({logLevel:'error',configFile:false,envDir:false,server:{middlewareMode:true,hmr:false},appType:'custom'})
let film
try {
  const {createBartender} = await server.ssrLoadModule('/server/bartender.ts')
  const {recommend} = await server.ssrLoadModule('/app/src/engines/advanced/search.ts')
  const {readDrinkSpec} = await server.ssrLoadModule('/app/src/domain/mixology/spec.ts')
  let active, consumed, delay = false
  const api = createBartender({DASHSCOPE_API_KEY:'recording-only'},{
    budget:{get available(){return !consumed},reserve(){assert.equal(consumed,false); consumed=true}},
    fetchUpstream:async()=>{
      if (delay) await new Promise(done=>setTimeout(done,active.elapsedMs))
      return Response.json({model:active.responseModel,choices:[{finish_reason:active.finishReason,message:{content:active.modelContent}}]})
    }})
  const send=input=>api.handle(new Request('http://localhost/api/bartender',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)}),'captured-'+active.currentCase)
  const reviews=[]
  const usable=new Map()
  for (const item of raw) {
    active=item; consumed=false
    const record=await read(join(capture,'case-'+item.currentCase+'.json'))
    const res=await send({...record.turns[0].request,requestId:crypto.randomUUID()})
    const body=await res.json()
    reviews.push({case:item.currentCase,attempt:item.attempt,status:res.status,state:body.conversationState??null,
      rawContentUsedWithoutEdits:true})
    if (body.conversationState==='suggest' && !usable.has(record.id)) usable.set(record.id,{item,record})
  }
  await writeFile(join(out,'adapter-results.json'),JSON.stringify(reviews,null,2)+'\n')
  delay=true
  for (const {item,record} of usable.values()) {
    active=item; consumed=false
    // A fresh context has no memory or prior records. The video uses the measured
    // latency of this response and the unedited model message captured on the live run.
    film ??=await openFilm(origin,out,api)
    const {response}=await film.exchange(record,[{role:'user',text:record.story}],send)
    assert.equal(response.status,200)
    const finalReply=await response.json()
    await film.finish({...record,finalReply})
    const cup = await read(join(out,'film',record.id+'-saved-drink.json'))
    assert.ok(readDrinkSpec(cup))
    assert.equal(cup.validation.status,'valid')
    assert.equal(cup.category,'zero-proof')
    assert.equal(cup.ingredients[0].amount,cup.recommendedRecipe[0].ml-5)
    const plans = await read(join(out,'film',record.id+'-plans.json'))
    let rows = finalReply.suggestedEmotionProfile.strings.map(row=>({...row,confirmedIntensity:row.suggestedIntensity}))
    for (const plan of plans) {
      if (plan.stage==='renamed') rows[0]={...cup.confirmedEmotion.strings[0],confirmedIntensity:rows[0].confirmedIntensity}
      if (plan.stage==='removed') rows.splice(1,1)
      if (plan.stage==='added') rows.splice(1,0,cup.confirmedEmotion.strings[1])
      if (plan.stage==='final') rows=cup.confirmedEmotion.strings
      const adaptive={schemaVersion:'adaptive-1',strings:rows}
      const best=recommend({story:record.story,alcohol:false,key:'spark',adaptive},cup.tastePreferences,cup.ingredientConstraints).candidates[0]
      assert.equal(best.recipe.name,plan.name)
      if (plan.stage==='final') {
        assert.deepEqual(best.target,cup.targetFlavor)
        assert.deepEqual(best.lines,cup.recommendedRecipe)
      }
      Object.assign(plan,{target:best.target,recipeId:best.recipe.id,ml:best.lines,weights:rows.map(r=>[r.labelZh,r.confirmedIntensity,r.flavorIntent])})
    }
    await writeFile(join(out,'film',record.id+'-verified-calculation.json'),JSON.stringify(plans,null,2)+'\n')
    await writeFile(join(out,'case-'+record.id+'.json'),JSON.stringify({
      id:record.id,story:record.story,source:record.source,delivery:'offline replay of unchanged model content',attempt:item.attempt,finalReply
    },null,2)+'\n')
  }
} finally {
  await film?.close()
  await server.close()
}
