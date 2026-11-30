// Mount on the published game's HTTPS origin. Secrets are supplied by the server runtime.
import { createBartender } from './bartender'

interface Bindings {
  API_ORIGIN?: string
  APP_ORIGIN: string
  DASHSCOPE_API_KEY?: string
  QWEN_BEIJING_WORKSPACE?: string
  QWEN_PRODUCTION_ATTEMPTS?: string
}

const paths = new Set(['/api/bartender', '/api/bartender/status', '/api/bartender/narrative'])
const fail = (status: number, code: string) => Response.json({error:{code}}, {
  status, headers:{'Cache-Control':'private, no-store'},
})

export function productionBartender(env: Bindings, fetchUpstream: typeof fetch = fetch) {
  // The explicit production grant has no lifetime request counter. createBartender
  // still applies minute windows, concurrent requests, deadlines and consent validation.
  const enabled = env.QWEN_PRODUCTION_ATTEMPTS === 'unlimited'
  const bartender = createBartender(enabled ? {
    DASHSCOPE_API_KEY:env.DASHSCOPE_API_KEY, QWEN_BEIJING_WORKSPACE:env.QWEN_BEIJING_WORKSPACE,
    QWEN_MODEL:'qwen-flash',
  } : {}, {fetchUpstream, webOrigin:env.APP_ORIGIN})
  return async (request: Request, client: string) => {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    if (url.protocol !== 'https:' || url.origin !== (env.API_ORIGIN ?? env.APP_ORIGIN) ||
        (origin !== null && origin !== env.APP_ORIGIN) ||
        (request.method !== 'GET' && origin !== env.APP_ORIGIN))
      return fail(403,'origin_denied')
    if (request.method === 'GET' && url.pathname === '/api/club/session' && url.searchParams.get('guest') === '1') {
      // This deployment has no identity provider or member database.
      return Response.json({guest:true, mode:'guest-only'}, {headers:{'Cache-Control':'private, no-store'}})
    }
    if (!paths.has(url.pathname)) return fail(404,'not_found')
    const cors = {
      'Access-Control-Allow-Origin':env.APP_ORIGIN, 'Vary':'Origin',
      'Access-Control-Expose-Headers':'X-Bartender-Source, X-Bartender-Strings, X-Bartender-Layers',
    }
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:{
      ...cors, 'Access-Control-Allow-Methods':'GET, POST', 'Access-Control-Allow-Headers':'Content-Type',
    }})
    const result = await bartender.handle(request,client)
    for (const [name,value] of Object.entries(cors)) result.headers.set(name,value)
    return result
  }
}

const instances = new WeakMap<Bindings,ReturnType<typeof productionBartender>>()
export default {
  fetch(request: Request, env: Bindings) {
    let handle = instances.get(env)
    if (!handle) {
      handle = productionBartender(env)
      instances.set(env,handle)
    }
    // Workers supplies the connecting address at its edge. Keep the rate window in memory.
    return handle(request, request.headers.get('CF-Connecting-IP') || 'public')
  },
}
