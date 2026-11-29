import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import { clubApi } from './api'
import { localDatabase } from './local'
import { emptyProfile } from '../../app/src/features/private-pantry/profile'
import worker from './worker'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'

describe('isolated connected API', () => {
  let storage: ReturnType<typeof localDatabase>, api: ReturnType<typeof clubApi>
  beforeEach(() => {
    storage = localDatabase()
    api = clubApi({
      db: storage.db,
      sessionKey: crypto.getRandomValues(new Uint8Array(48)),
      mode: 'local-test',
    })
  })
  afterEach(() => storage.sql.close())
  type Client = { id: string; cookie: string; device: string }
  function send(
    path: string,
    body?: unknown,
    client?: Client,
    more: Record<string, string> = {},
  ) {
    return api(
      new Request('http://localhost/api/club/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          origin: 'http://localhost',
          'content-type': 'application/json',
          ...(client
            ? { cookie: client.cookie, 'x-club-account': client.id }
            : {}),
          ...more,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    )
  }
  async function login(alias = 'amber'): Promise<Client> {
    const r = await send('login', { alias })
    expect(r.status).toBe(200)
    expect(r.headers.get('set-cookie')).toContain('HttpOnly')
    const data = await r.json()
    return {
      id: data.user.id,
      device: data.deviceId,
      cookie: r.headers.get('set-cookie')!.split(';')[0],
    }
  }
  const op = {
    kind: 'pantry',
    id: 'profile',
    opId: 'one',
    baseVersion: 0,
    value: emptyProfile(),
  }
  async function apply(c: Client, ops: unknown[] = [op]) {
    return (await (await send('push', { operations: ops }, c)).json()).results
  }
  async function changes(c: Client) {
    return (await (await send('changes', undefined, c)).json()).changes
  }

  it('lets a fresh guest discover membership without opening a protected session or creating a cookie', async () => {
    const guest = await send('session?guest=1')
    expect(guest.status).toBe(200)
    expect(await guest.json()).toEqual({mode:'local-test', guest:true})
    expect(guest.headers.get('cache-control')).toContain('no-store')
    expect(guest.headers.has('set-cookie')).toBe(false)
    expect((await send('session')).status).toBe(401)
    expect((await send('changes?guest=1')).status).toBe(401)
    const member = await login()
    expect(await (await send('session?guest=1', undefined, member)).json()).toEqual(await (await send('session', undefined, member)).json())
  })

  it('requires identity, valid signed cookie and same-origin JSON', async () => {
    expect((await send('changes')).status).toBe(401)
    expect(
      (
        await send('login', { alias: 'amber' }, undefined, {
          origin: 'https://elsewhere.invalid',
        })
      ).status,
    ).toBe(403)
    expect(
      (
        await send('login', { alias: 'amber' }, undefined, {
          'content-type': 'text/plain',
        })
      ).status,
    ).toBe(415)
    const c = await login()
    expect(
      (
        await send('session', undefined, {
          ...c,
          cookie: 'rsc-test-session=invalid',
        })
      ).status,
    ).toBe(401)
    expect(
      (await send('session', undefined, c)).headers.get('cache-control'),
    ).toContain('no-store')
    expect(
      (
        await send('push', { operations: [op] }, c, {
          'x-club-account': 'another',
        })
      ).status,
    ).toBe(403)
  })
  it('accepts only supported shape and size without echoing private content', async () => {
    const c = await login()
    const marker = 'private test marker'
    expect(
      (await send('push', { operations: [], private: marker }, c)).status,
    ).toBe(400)
    expect(
      (await send('push', { private: 'x'.repeat(270000) }, c)).status,
    ).toBe(413)
    expect(
      await apply(c, [
        { ...op, value: { ...op.value, story: marker } },
        { ...op, id: 'other' },
      ]),
    ).toEqual([
      expect.objectContaining({ status: 'invalid' }),
      expect.objectContaining({ status: 'invalid' }),
    ])
    expect(await changes(c)).toEqual([])
  })
  it('isolates owners with identical resource ids and enforces revocation', async () => {
    const a = await login(),
      b = await login('indigo'),
      second = await login()
    expect(second.id).toBe(a.id)
    await apply(a)
    expect(await changes(b)).toEqual([])
    await apply(b, [{ ...op, value: { ...op.value, zeroOnly: false } }])
    expect((await changes(a))[0].value.zeroOnly).toBe(true)
    expect((await send('revoke', { deviceId: a.device }, b)).status).toBe(200)
    expect((await send('session', undefined, a)).status).toBe(200)
    await send('revoke', { deviceId: a.device }, second)
    expect((await send('session', undefined, a)).status).toBe(401)
    expect((await send('session', undefined, second)).status).toBe(200)
    await send('logout', {}, second)
    expect((await send('session', undefined, second)).status).toBe(401)
  })
  it('detects concurrent version conflicts, deduplicates retries, permits partial batches', async () => {
    const a = await login(),
      b = await login()
    const replies = await Promise.all([
      apply(a),
      apply(b, [{ ...op, opId: 'two' }]),
    ])
    expect(
      replies
        .flat()
        .map((r) => r.status)
        .sort(),
    ).toEqual(['applied', 'conflict'])
    const winner =
      replies[0][0].status === 'applied' ? op : { ...op, opId: 'two' }
    expect(
      (await apply(a, [winner, { ...winner, value: null }])).map(
        (r: { status: string }) => r.status,
      ),
    ).toEqual(['applied', 'invalid'])
    const first = (await changes(b))[0]
    await apply(a, [{ ...op, opId: 'three', baseVersion: 1, value: null }])
    const next = await (
      await send('changes?cursor=' + first.cursor, undefined, b)
    ).json()
    expect(next.changes).toMatchObject([{ version: 2, value: null }])
    expect((await apply(a, [winner]))[0].version).toBe(1)
    expect((await changes(b))[0].value).toBe(null)
  })
  it('cloud erasure synchronizes tombstones and account erasure cascades', async () => {
    const a = await login(),
      b = await login()
    await apply(a)
    expect((await send('delete-cloud', { confirm: true }, a)).status).toBe(200)
    expect(await changes(b)).toMatchObject([{ version: 2, value: null }])
    expect((await send('delete-account', {}, b)).status).toBe(400)
    expect((await send('delete-account', { confirm: true }, b)).status).toBe(
      200,
    )
    for (const table of ['members', 'devices', 'entries', 'operations'])
      expect(
        storage.sql.prepare('SELECT COUNT(*) AS n FROM ' + table).get()!.n,
      ).toBe(0)
    expect((await send('session', undefined, a)).status).toBe(401)
    expect((await login()).id).not.toBe(a.id)
  })
  it('keeps names as bound data and private markers out of application logs', async () => {
    const logged: string[] = []
    const spies = (['log','info','warn','error','debug'] as const).map(method =>
      vi.spyOn(console,method).mockImplementation((...args) => { logged.push(JSON.stringify(args)) }))
    try {
      const c = await login(), other = await login('indigo')
      const name = "O'Brien <em>旧纸</em>"
      const secret = 'local-only-story-marker'
      expect((await send('profile',{name},c)).status).toBe(200)
      expect((await (await send('session',undefined,c)).json()).user.name).toBe(name)
      expect((await (await send('session',undefined,other)).json()).user.name).not.toBe(name)
      expect((await send('push',{private:secret},c)).status).toBe(400)
      const text = logged.join(' ')
      for (const marker of [secret,name,c.cookie,c.id]) expect(text).not.toContain(marker)
    } finally { for (const spy of spies) spy.mockRestore() }
  })
  it('enforces expiry and limits', async () => {
    const c = await login()
    storage.sql.prepare('UPDATE devices SET expires=0 WHERE id=?').run(c.device)
    expect((await send('session', undefined, c)).status).toBe(401)
    storage.sql
      .prepare('UPDATE windows SET hits=40 WHERE bucket=?')
      .run('login')
    expect((await send('login', { alias: 'amber' })).status).toBe(429)
  })
  it('binds a verified synthetic Access subject to a secure revocable device', async () => {
    const env = {
      CLUB_DB: storage.db,
      CLUB_SESSION_SECRET: 'fixture-secret'.repeat(4),
      ACCESS_AUD: 'isolated-app',
      ACCESS_ISSUER: 'https://rsc-fixture.cloudflareaccess.com',
    }
    const keys = await generateKeyPair('RS256')
    const publicJwk = {
      ...(await exportJWK(keys.publicKey)),
      kid: 'fixture',
      alg: 'RS256',
    }
    const resolveKeys = vi.fn(async (address: string | URL) => {
      expect(String(address)).toBe(env.ACCESS_ISSUER + '/cdn-cgi/access/certs')
      return Response.json({ keys: [publicJwk] })
    })
    vi.stubGlobal('fetch', resolveKeys)
    try {
      async function callback(
        audience: string,
        issuer: string,
        expires: string | number,
      ) {
        const jwt = await new SignJWT({ email: 'member@example.invalid' })
          .setProtectedHeader({ alg: 'RS256', kid: 'fixture' })
          .setSubject('fixture-person')
          .setAudience(audience)
          .setIssuer(issuer)
          .setExpirationTime(expires)
          .sign(keys.privateKey)
        return worker.fetch(
          new Request('https://club.example/api/club/access-login', {
            headers: { 'cf-access-jwt-assertion': jwt },
          }),
          env,
        )
      }
      expect(
        (await callback('other-app', env.ACCESS_ISSUER, '5m')).status,
      ).toBe(401)
      expect(
        (
          await callback(
            env.ACCESS_AUD,
            'https://different.example.invalid',
            '5m',
          )
        ).status,
      ).toBe(401)
      expect(
        (await callback(env.ACCESS_AUD, env.ACCESS_ISSUER, 1)).status,
      ).toBe(401)
      const login = await callback(env.ACCESS_AUD, env.ACCESS_ISSUER, '5m')
      expect(login.status).toBe(303)
      expect(login.headers.get('location')).toBe('/')
      const cookie = login.headers.get('set-cookie')!
      expect(cookie).toContain('__Host-rsc-session=')
      expect(cookie).toContain('; Secure')
      const session = await worker.fetch(
        new Request('https://club.example/api/club/session', {
          headers: { cookie: cookie.split(';')[0] },
        }),
        env,
      )
      expect(await session.json()).toMatchObject({
        mode: 'access',
        user: { name: '私人会员' },
      })
      expect(resolveKeys).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('can delete at the storage cap and reports per-item errors without blocking following operations', async () => {
    const c = await login()
    const first = await apply(c, [
      {
        ...op,
        opId: 'oversize',
        value: { ...op.value, padding: 'x'.repeat(66000) },
      },
      op,
    ])
    expect(first.map((r: { status: string }) => r.status)).toEqual([
      'invalid',
      'applied',
    ])
    storage.sql
      .prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<49999)
      INSERT INTO operations(owner,op,digest,version) SELECT ?, 'fixture-'||i,'fixture',1 FROM n`,
      )
      .run(c.id)
    const atCap = await apply(c, [
      { ...op, opId: 'full', baseVersion: 1 },
      { ...op, opId: 'erase', baseVersion: 1, value: null },
    ])
    expect(atCap.map((r: { status: string }) => r.status)).toEqual([
      'invalid',
      'applied',
    ])
    expect((await changes(c))[0].value).toBe(null)
  })
  it('production rejects synthetic identities and missing Access assertion', async () => {
    const env = {
      CLUB_DB: storage.db,
      CLUB_SESSION_SECRET: 'x'.repeat(48),
      ACCESS_AUD: 'test',
      ACCESS_ISSUER: 'https://example.cloudflareaccess.com',
    }
    const r = await worker.fetch(
      new Request('https://club.example/api/club/access-login'),
      env,
    )
    expect(r.status).toBe(401)
    expect(
      (
        await worker.fetch(
          new Request('https://club.example/api/club/login', {
            method: 'POST',
            headers: {
              origin: 'https://club.example',
              'content-type': 'application/json',
            },
            body: '{"alias":"amber"}',
          }),
          env,
        )
      ).status,
    ).toBe(401)
  })
  it('restores an isolated SQLite snapshot and reopens schema version one', async () => {
    const c = await login()
    await apply(c)
    const directory = mkdtempSync(join(tmpdir(), 'club-migration-'))
    try {
      const file = join(directory, 'backup.sqlite')
      storage.sql.prepare('VACUUM INTO ?').run(file)
      const restored = localDatabase(file)
      expect(
        restored.sql.prepare('PRAGMA integrity_check').get()!.integrity_check,
      ).toBe('ok')
      expect(
        restored.sql.prepare('SELECT value FROM entries').get()!.value,
      ).toBe(JSON.stringify(op.value))
      restored.sql.close()
      const future = new DatabaseSync(file)
      future.exec('PRAGMA user_version=2')
      future.close()
      expect(() => localDatabase(file)).toThrow('Unsupported club schema')
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
