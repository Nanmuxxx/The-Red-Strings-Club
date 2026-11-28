import type { Plugin, Connect } from 'vite'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash, randomBytes } from 'node:crypto'
import { Readable } from 'node:stream'
import { clubApi } from './api'
import { localDatabase } from './local'

export function connectedPlugin(): Plugin {
  function register(server: {
    middlewares: Connect.Server
    httpServer: { once: Function } | null
  }) {
    let backend: ReturnType<typeof clubApi> | undefined
    server.middlewares.use(async (req, res, next) => {
      if (!req.url?.startsWith('/api/club/')) return next()
      try {
        const remote = req.socket.remoteAddress
        if (
          !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote ?? '') ||
          !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(
            req.headers.host ?? '',
          )
        ) {
          res.writeHead(403, { 'Cache-Control': 'no-store' }).end()
          return
        }
        if (!backend) {
          const dir = resolve(
            process.env.CLUB_LOCAL_DIR ??
              join(
                tmpdir(),
                'rsc-connected-' +
                  createHash('sha256')
                    .update(process.cwd())
                    .digest('hex')
                    .slice(0, 16),
              ),
          )
          mkdirSync(dir, { recursive: true, mode: 0o700 })
          const secret = join(dir, 'test-session.key')
          try {
            writeFileSync(secret, randomBytes(48), { mode: 0o600, flag: 'wx' })
          } catch (e) {
            if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
          }
          const { db, sql } = localDatabase(
            join(dir, 'club.sqlite'),
            resolve('platform/connected/migrations/0001_club.sql'),
          )
          server.httpServer?.once('close', () => sql.close())
          backend = clubApi({
            db,
            mode: 'local-test',
            sessionKey: readFileSync(secret),
          })
        }
        const headers = new Headers()
        for (const [k, v] of Object.entries(req.headers))
          if (typeof v === 'string') headers.set(k, v)
        const init: RequestInit & { duplex?: 'half' } = {
          method: req.method,
          headers,
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>
          init.duplex = 'half'
        }
        const response = await backend(
          new Request('http://' + req.headers.host + req.url, init),
        )
        res
          .writeHead(response.status, Object.fromEntries(response.headers))
          .end(await response.text())
      } catch {
        res.writeHead(503, { 'Cache-Control': 'no-store' }).end()
      }
    })
  }
  return {
    name: 'local-connected-api',
    configureServer: register,
    configurePreviewServer: register,
  }
}
