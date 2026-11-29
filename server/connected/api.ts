import { jwtVerify, SignJWT } from 'jose'
import { first, query, type Database } from './db'
import { change, push } from './sync'

export interface Options {
  db: Database
  mode: 'local-test' | 'access'
  sessionKey: Uint8Array
  accessIdentity?: (request: Request) => Promise<string>
}
const ttl = 8 * 60 * 60
const limit = 256 * 1024
const prefix = '/api/club/'
class Failure extends Error {
  constructor(readonly code: number) {
    super()
  }
}
function fail(code: number): never {
  throw new Failure(code)
}
function json(
  status: number,
  data: unknown,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  })
}
async function bodyOf(req: Request) {
  if (
    req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json'
  )
    fail(415)
  if (Number(req.headers.get('content-length')) > limit) fail(413)
  const reader = req.body?.getReader()
  if (!reader) fail(400)
  const chunks: Uint8Array[] = []
  let length = 0
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done) break
    length += chunk.value.byteLength
    if (length > limit) {
      await reader.cancel()
      fail(413)
    }
    chunks.push(chunk.value)
  }
  const bytes = new Uint8Array(length)
  let pos = 0
  for (const chunk of chunks) {
    bytes.set(chunk, pos)
    pos += chunk.length
  }
  let value
  try {
    value = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    fail(400)
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400)
  return value as Record<string, unknown>
}
async function rate(db: Database, key: string, max: number) {
  const now = Math.floor(Date.now() / 60000)
  const row = await first(
    db,
    `INSERT INTO windows(bucket,window,hits) VALUES(?,?,1)
  ON CONFLICT(bucket) DO UPDATE SET window=excluded.window,hits=CASE WHEN windows.window=excluded.window THEN hits+1 ELSE 1 END RETURNING hits`,
    key,
    now,
  )
  if (Number(row.hits) > max) fail(429)
}

export function clubApi(options: Options) {
  const { db, mode, sessionKey } = options
  const cookieName =
    mode === 'access' ? '__Host-rsc-session' : 'rsc-test-session'
  const cookie = (token: string, age: number) =>
    cookieName +
    '=' +
    token +
    '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
    age +
    (mode === 'access' ? '; Secure' : '')
  const issuer = 'rsc.club/' + mode
  async function handle(req: Request) {
    const url = new URL(req.url),
      endpoint = url.pathname.slice(prefix.length)
    if (!url.pathname.startsWith(prefix)) fail(404)
    if (
      mode === 'local-test' &&
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    )
      fail(403)
    if (req.method !== 'GET' && req.method !== 'POST') fail(405)
    if (req.method === 'POST' && req.headers.get('origin') !== url.origin)
      fail(403)
    const body = req.method === 'POST' ? await bodyOf(req) : {}
    const route = req.method + ' ' + endpoint
    if (
      (route === 'POST login' && mode === 'local-test') ||
      (route === 'GET access-login' && mode === 'access')
    ) {
      await rate(db, 'login', 40)
      let subject: string, name: string
      if (mode === 'local-test') {
        if (body.alias !== 'amber' && body.alias !== 'indigo') fail(400)
        subject = 'test/' + body.alias
        name = body.alias === 'amber' ? '琥珀' : '靛蓝'
      } else {
        try {
          subject = 'access/' + (await options.accessIdentity!(req))
        } catch {
          fail(401)
        }
        name = '私人会员'
      }
      const device = crypto.randomUUID(),
        now = Date.now()
      const [, , , users] = await db.batch([
        query(
          db,
          'INSERT OR IGNORE INTO members(id,subject,name) VALUES(?,?,?)',
          crypto.randomUUID(),
          subject,
          name,
        ),
        query(
          db,
          'DELETE FROM devices WHERE owner=(SELECT id FROM members WHERE subject=?) AND expires<=?',
          subject,
          now,
        ),
        query(
          db,
          'INSERT INTO devices SELECT ?,id,?,? FROM members WHERE subject=?',
          device,
          now,
          now + ttl * 1000,
          subject,
        ),
        query(db, 'SELECT id,name FROM members WHERE subject=?', subject),
      ])
      const user = users.results[0]
      const token = await new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(device)
        .setIssuer(issuer)
        .setAudience('club')
        .setIssuedAt()
        .setExpirationTime('8h')
        .sign(sessionKey)
      const headers = { 'Set-Cookie': cookie(token, ttl) }
      return route === 'GET access-login'
        ? new Response(null, {
            status: 303,
            headers: { ...headers, Location: '/', 'Cache-Control': 'no-store' },
          })
        : json(
            200,
            {
              mode,
              user,
              deviceId: device,
              expiresAt: new Date(now + ttl * 1000).toISOString(),
            },
            headers,
          )
    }
    const token = (req.headers.get('cookie') || '')
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(cookieName + '='))
      ?.slice(cookieName.length + 1)
    if (!token) {
      if (route === 'GET session' && url.searchParams.get('guest') === '1')
        return json(200, {mode, guest:true})
      fail(401)
    }
    let device: string
    try {
      const { payload } = await jwtVerify(token, sessionKey, {
        issuer,
        audience: 'club',
        algorithms: ['HS256'],
        requiredClaims: ['exp', 'sub'],
      })
      device = payload.sub!
    } catch {
      fail(401)
    }
    const member = await first(
      db,
      'SELECT members.id,name,expires FROM members JOIN devices ON devices.owner=members.id WHERE devices.id=? AND expires>?',
      device,
      Date.now(),
    )
    if (!member) fail(401)
    const owner = String(member.id)
    if (route === 'GET session')
      return json(200, {
        mode,
        user: { id: owner, name: member.name },
        deviceId: device,
        expiresAt: new Date(Number(member.expires)).toISOString(),
      })
    if (req.headers.get('x-club-account') !== owner) fail(403)
    await rate(db, owner, 240)
    switch (route) {
      case 'POST logout':
        await query(
          db,
          'DELETE FROM devices WHERE owner=? AND id=?',
          owner,
          device,
        ).all()
        return json(200, { ok: true }, { 'Set-Cookie': cookie('', 0) })
      case 'GET devices': {
        const { results } = await query(
          db,
          'SELECT id,created,expires FROM devices WHERE owner=? AND expires>? ORDER BY created DESC',
          owner,
          Date.now(),
        ).all()
        return json(200, {
          devices: results.map((r) => ({
            id: r.id,
            createdAt: new Date(Number(r.created)).toISOString(),
            expiresAt: new Date(Number(r.expires)).toISOString(),
          })),
        })
      }
      case 'POST revoke':
        if (typeof body.deviceId !== 'string') fail(400)
        await query(
          db,
          'DELETE FROM devices WHERE owner=? AND id=?',
          owner,
          body.deviceId,
        ).all()
        return json(200, { ok: true })
      case 'POST profile':
        if (
          typeof body.name !== 'string' ||
          !body.name.trim() ||
          body.name.length > 60
        )
          fail(400)
        await query(
          db,
          'UPDATE members SET name=? WHERE id=?',
          body.name.trim(),
          owner,
        ).all()
        return json(200, { user: { id: owner, name: body.name.trim() } })
      case 'POST delete-account':
        if (body.confirm !== true) fail(400)
        await db.batch([
          query(db, 'DELETE FROM members WHERE id=?', owner),
          query(db, 'DELETE FROM windows WHERE bucket=?', owner),
        ])
        return json(200, { ok: true }, { 'Set-Cookie': cookie('', 0) })
      case 'POST delete-cloud': {
        if (body.confirm !== true) fail(400)
        const tag = 'erase:' + crypto.randomUUID() + ':'
        await db.batch([
          query(
            db,
            `INSERT INTO operations(owner,op,digest,version) SELECT owner,?||seq,'erase',version+1 FROM entries WHERE owner=? AND value IS NOT NULL`,
            tag,
            owner,
          ),
          query(
            db,
            `UPDATE entries SET version=version+1,value=NULL,seq=(SELECT seq FROM operations WHERE owner=entries.owner AND op=?||entries.seq)
          WHERE owner=? AND value IS NOT NULL`,
            tag,
            owner,
          ),
        ])
        return json(200, { ok: true })
      }
      case 'GET changes': {
        const cursor = Number(url.searchParams.get('cursor') ?? 0)
        if (!Number.isSafeInteger(cursor) || cursor < 0) fail(400)
        const { results } = await query(
          db,
          'SELECT kind,id,seq,version,value FROM entries WHERE owner=? AND seq>? ORDER BY seq LIMIT 51',
          owner,
          cursor,
        ).all()
        const changes = results.slice(0, 50).map(change)
        return json(200, {
          changes,
          cursor: changes.at(-1)?.cursor ?? cursor,
          more: results.length > 50,
        })
      }
      case 'POST push': {
        if (
          Object.keys(body).length !== 1 ||
          !Array.isArray(body.operations) ||
          !body.operations.length ||
          body.operations.length > 32
        )
          fail(400)
        const results = []
        for (const op of body.operations)
          results.push(await push(db, { owner, device }, op))
        return json(200, { results })
      }
      default:
        fail(404)
    }
  }
  return async (req: Request) => {
    try {
      return await handle(req)
    } catch (err) {
      const status = err instanceof Failure ? err.code : 503
      return json(status, { mode, error: status })
    }
  }
}
