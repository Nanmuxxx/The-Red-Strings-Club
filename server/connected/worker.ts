import { createRemoteJWKSet, jwtVerify } from 'jose'
import { clubApi } from './api'
import type { Database } from './db'
interface Env {
  CLUB_DB: Database
  ACCESS_ISSUER: string
  ACCESS_AUD: string
  CLUB_SESSION_SECRET: string
}
const keys = new Map<string, ReturnType<typeof createRemoteJWKSet>>()
export default {
  async fetch(request: Request, env: Env) {
    if (
      !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(
        env.ACCESS_ISSUER,
      ) ||
      !env.ACCESS_AUD ||
      env.CLUB_SESSION_SECRET?.length < 43 ||
      !env.CLUB_SESSION_SECRET
    )
      return new Response(null, {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      })
    return clubApi({
      mode: 'access',
      db: env.CLUB_DB,
      sessionKey: new TextEncoder().encode(env.CLUB_SESSION_SECRET),
      accessIdentity: async (req) => {
        let jwks = keys.get(env.ACCESS_ISSUER)
        if (!jwks) {
          jwks = createRemoteJWKSet(
            new URL(env.ACCESS_ISSUER + '/cdn-cgi/access/certs'),
          )
          keys.set(env.ACCESS_ISSUER, jwks)
        }
        const { payload } = await jwtVerify(
          req.headers.get('cf-access-jwt-assertion') ?? '',
          jwks,
          {
            issuer: env.ACCESS_ISSUER,
            audience: env.ACCESS_AUD,
            algorithms: ['RS256'],
            requiredClaims: ['sub', 'exp', 'email'],
          },
        )
        return env.ACCESS_ISSUER + '/' + payload.sub!
      },
    })(request)
  },
}
