import {expect,it,vi} from 'vitest'
import worker, {productionBartender} from './production-bartender'

it('publishes capabilities only on the bound origin and only under the explicit production grant',async()=>{
  const origin = 'https://example.test'
  const upstream = vi.fn()
  const env = {APP_ORIGIN:origin,DASHSCOPE_API_KEY:'unit-test'}
  const probe = new Request(origin+'/api/bartender/status')
  const disabled = productionBartender(env,upstream)
  expect(await (await disabled(probe,'guest')).json()).toMatchObject({available:false})
  const enabled = productionBartender({...env,QWEN_PRODUCTION_ATTEMPTS:'unlimited'},upstream)
  expect(await (await enabled(probe,'guest')).json()).toMatchObject({available:true,provider:'qwen'})
  expect((await enabled(new Request(origin+'/api/bartender',{method:'POST'}),'guest')).status).toBe(403)
  expect((await enabled(new Request('https://other.test/api/bartender/status'),'guest')).status).toBe(403)
  expect(upstream).not.toHaveBeenCalled()
})

it('admits more than nine provider attempts and retains the request rate limit',async()=>{
  const origin = 'https://example.test'
  const reply = {schemaVersion:'2.0',dialogue:'你想记住哪一刻？',conversationState:'clarify',
    storySummary:'',observedEmotions:[],suggestedEmotionProfile:null,suggestionReason:'',
    clarificationQuestion:'是哪一刻？',readyForTuning:false,optionalChoices:[]}
  const upstream = vi.fn(async()=>Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(reply)}}]}))
  const handle = productionBartender({APP_ORIGIN:origin,DASHSCOPE_API_KEY:'unit-test',QWEN_PRODUCTION_ATTEMPTS:'unlimited'},upstream)
  const submit = ()=>handle(new Request(origin+'/api/bartender',{method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({schemaVersion:'2.0',language:'zh',consent:true,requestId:crypto.randomUUID(),
      turns:[{role:'user',text:'我今天去散步了。'}]})}),'guest')
  for (let i=0;i<12;i++) expect((await submit()).status).toBe(200)
  expect((await submit()).status).toBe(429)
  expect(upstream).toHaveBeenCalledTimes(12)
})

it('allows only the published game origin to use a separately hosted API',async()=>{
  const web='https://work.example', api='https://service.example'
  const handler=productionBartender({APP_ORIGIN:web,API_ORIGIN:api,QWEN_PRODUCTION_ATTEMPTS:'unlimited',DASHSCOPE_API_KEY:'unit-test'})
  const probe=(origin:string,method:string)=>handler(new Request(api+'/api/bartender/status',{
    method,headers:{Origin:origin,'Sec-Fetch-Site':'cross-site'},
  }),'guest')
  expect((await probe('https://other.example','OPTIONS')).status).toBe(403)
  expect((await probe(web,'OPTIONS')).status).toBe(204)
  const res=await probe(web,'GET')
  expect(res.headers.get('Access-Control-Allow-Origin')).toBe(web)
  expect(res.headers.get('Access-Control-Expose-Headers')).toContain('X-Bartender-Strings')
  expect(await res.json()).toMatchObject({available:true})
})

it('advertises the guest-only archive without opening any member API', async () => {
  const origin = 'https://bar.example'
  const upstream = vi.fn()
  const handle = productionBartender({APP_ORIGIN:origin}, upstream)
  const get = (path:string) => handle(new Request(origin+path), 'guest')
  const reply = await get('/api/club/session?guest=1')
  expect(await reply.json()).toEqual({guest:true,mode:'guest-only'})
  expect(reply.headers.get('Cache-Control')).toContain('no-store')
  expect((await get('/api/club/session')).status).toBe(404)
  expect((await get('/api/club/changes')).status).toBe(404)
  expect(upstream).not.toHaveBeenCalled()
})

it('isolates the burst limit for guests on different Cloudflare connections',async()=>{
  const origin = 'https://bar.test'
  const env = {APP_ORIGIN:origin}
  const post = (address:string) => worker.fetch(new Request(origin+'/api/bartender',{
    method:'POST',headers:{Origin:origin,'CF-Connecting-IP':address,'Content-Type':'application/json'},
    body:JSON.stringify({schemaVersion:'2.0',language:'zh',consent:true,requestId:crypto.randomUUID(),
      turns:[{role:'user',text:'今天去散步了。'}]}),
  }),env)
  for (let i=0;i<12;i++) expect((await post('192.0.2.1')).status).toBe(503)
  expect((await post('192.0.2.1')).status).toBe(429)
  expect((await post('192.0.2.2')).status).toBe(503)
})
