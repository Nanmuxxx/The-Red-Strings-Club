import type { IncomingMessage } from 'node:http'
import type { Connect, Plugin } from 'vite'
import { sessionBudget } from './session-budget'
import { createBartender } from './bartender'

// A cancelled read drains the Node request so a structured 413 can still reach the client.
function inputStream(req: IncomingMessage) {
  const chunks = req.iterator({ destroyOnReturn: false })
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const chunk = await chunks.next()
      if (chunk.done) controller.close()
      else controller.enqueue(chunk.value)
    },
    async cancel() {
      req.resume()
      await chunks.return?.()
    },
  })
}

export function bartenderPlugin(env: Record<string, string | undefined>, webPreview = false): Plugin {
  const budget = sessionBudget(env.BARTENDER_V08_SESSION_ATTEMPTS, env.BARTENDER_LOCAL_GRANT_DIR)
  const service = createBartender(env, { budget })
  const middleware: Connect.NextHandleFunction = async (req, res, next) => {
    const path = req.url?.split('?')[0]
    if (path !== '/api/bartender' && path !== '/api/bartender/status' && path !== '/api/bartender/narrative') return next()
    // This adapter is for a loopback development server. A Worker supplies its own public origin.
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/i.test(req.headers.host ?? '')) {
      res.writeHead(403, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ error: { code: 'origin_denied' } }))
      return
    }
    if (webPreview && req.method === 'POST' && req.headers.origin !== 'http://' + req.headers.host) {
      res.writeHead(403, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ error: { code: 'origin_denied' } }))
      return
    }
    const controller = new AbortController()
    const close = () => { if (!res.writableEnded) controller.abort() }
    res.once('close', close)
    try {
      const headers = new Headers()
      for (const key of ['accept', 'content-type', 'content-length', 'origin', 'sec-fetch-site']) {
        const value = req.headers[key]
        if (typeof value === 'string') headers.set(key, value)
      }
      const init: RequestInit & { duplex?: 'half' } = {
        method: req.method, headers, signal: controller.signal,
      }
      if (req.method === 'POST') {
        init.duplex = 'half'
        init.body = inputStream(req)
      }
      const request = new Request('http://' + req.headers.host + path, init)
      const reply = await service.handle(request, req.socket.remoteAddress)
      if (!res.destroyed) {
        res.writeHead(reply.status, Object.fromEntries(reply.headers))
        if (env.BARTENDER_LOCAL_GRANT_DIR && path === '/api/bartender/status' && reply.ok) {
          res.end(JSON.stringify({...await reply.json(), remainingUpstreamRequests:budget.remaining}))
        } else {
          res.end(await reply.text())
        }
      }
      if (env.BARTENDER_USAGE_LOG === '1' && req.method === 'POST') {
        console.info('[bartender usage]', JSON.stringify(service.usage()))
      }
    } catch {
      if (!res.destroyed && !res.headersSent) {
        res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify({ error: { code: 'invalid_request' } }))
      }
    } finally {
      res.removeListener('close', close)
    }
  }
  return {
    name: 'local-bartender-api',
    configureServer(server) { server.middlewares.use(middleware) },
    configurePreviewServer(server) { server.middlewares.use(middleware) },
  }
}
