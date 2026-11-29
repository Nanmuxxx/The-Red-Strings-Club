// Loopback-only static fixture for repeatable comparison and update rehearsal.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { extname } from 'node:path'
import type { AddressInfo } from 'node:net'

export async function testHost(edition: 'portable' | 'web') {
  const meta = JSON.parse(await readFile(new URL('../../dist/sizes.json', import.meta.url), 'utf8'))
  const names = edition === 'portable' ? ['index.html'] : meta.entries.map((e: {path:string}) => e.path)
  const files = new Map<string,Buffer>()
  for (const name of names) files.set('/' + name, await readFile(new URL('../../dist/' + edition + '/' + name, import.meta.url)))
  const types: Record<string,string> = {'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.woff2':'font/woff2','.m4a':'audio/mp4','.png':'image/png','.webmanifest':'application/manifest+json'}
  let revision = ''
  let mismatchedShell = false
  const rows: {path:string,status:number,bytes:number}[] = []
  const server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://localhost')
    const file = url.pathname === '/' ? '/index.html' : url.pathname
    let data = files.get(file)
    let type = types[extname(file)]
    if (file === '/api/club/session') {
      const handshake = url.searchParams.get('guest') === '1'
      const status = handshake ? 200 : 401
      const guest = Buffer.from(JSON.stringify(handshake ? {mode:'local-test',guest:true} : {mode:'local-test',error:401}))
      rows.push({path:file,status,bytes:guest.length})
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'private, no-store'}).end(guest)
      return
    }
    const api = file === '/api/bartender/status'
    if (api) { data = Buffer.from('{"available":false,"provider":null}'); type = 'application/json' }
    if (!data) { res.writeHead(404).end(); return }
    if (file === '/sw.js' && revision) data = Buffer.from(data.toString().replace(meta.version, revision))
    if (file === '/index.html' && mismatchedShell) data = Buffer.from('Different public shell')
    const etag = '"' + createHash('sha256').update(data).digest('hex') + '"'
    const headers = {'Content-Type':type, ETag:etag, 'Cache-Control': api ? 'no-store' : file.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, no-cache', Vary:'Accept-Encoding'}
    if (!api && req.headers['if-none-match'] === etag) {
      rows.push({path:file,status:304,bytes:0})
      res.writeHead(304,headers).end()
      return
    }
    const compress = /text\/|json/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')
    const payload = compress ? gzipSync(data, {level:6}) : data
    rows.push({path:file,status:200,bytes:payload.length})
    res.writeHead(200,{...headers,'Content-Length':payload.length,...(compress ? {'Content-Encoding':'gzip'} : {})}).end(payload)
  })
  await new Promise<void>(resolve => server.listen(0,'127.0.0.1', resolve))
  return {url:'http://127.0.0.1:' + (server.address() as AddressInfo).port,
    revise(value: string, corrupt = false) { revision = value; mismatchedShell = corrupt },
    take() { return rows.splice(0) },
    close() { server.closeAllConnections(); return new Promise<void>(resolve => server.close(() => resolve())) },
  }
}
