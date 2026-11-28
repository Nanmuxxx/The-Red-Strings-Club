export type MemberMode = 'local-test' | 'access'
export interface MemberSession {
  user: { id: string; name: string }
  deviceId: string
  mode: MemberMode
  expiresAt?: string
}
interface SessionReply { user?: MemberSession['user']; deviceId?: string; mode?: MemberMode; expiresAt?: string }

export function createMemberAuth(portable: boolean, changed: (before: MemberSession|null, after: MemberSession|null) => void) {
  let session: MemberSession | null = null
  let mode: MemberMode | null = null
  let sequence = 0
  let timer = 0
  let channel: BroadcastChannel | undefined
  if (!portable && typeof BroadcastChannel !== 'undefined') channel = new BroadcastChannel('red-strings-club-session-v1')

  function assign(next: MemberSession|null) {
    const previous = session
    session = next
    clearTimeout(timer)
    if (next?.expiresAt) {
      const expiresIn = Date.parse(next.expiresAt) - Date.now()
      if (Number.isFinite(expiresIn)) timer = window.setTimeout(() => {
        ++sequence
        assign(null)
        void refresh().catch(() => {})
      }, Math.min(Math.max(0,expiresIn), 2147483647))
    }
    changed(previous, next)
  }

  async function request(path: string, body?: object, owner = session?.user.id) {
    if (portable) throw Error('此版本在本机运行。')
    const headers: Record<string,string> = {}
    if (owner) headers['X-Club-Account'] = owner
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    try {
      return await fetch('/api/club/' + path, { method: body === undefined ? 'GET' : 'POST', headers,
        body:body === undefined ? undefined : JSON.stringify(body), credentials:'same-origin', cache:'no-store',
        signal:AbortSignal.timeout(12000) })
    } catch { throw Error('暂时联系不上会员档案室。本机调酒和收藏仍可使用。') }
  }

  function decode(data: SessionReply): MemberSession {
    if (!data.user || typeof data.user.id !== 'string' || typeof data.user.name !== 'string' ||
      typeof data.deviceId !== 'string' || (data.mode !== 'local-test' && data.mode !== 'access'))
      throw Error('档案室返回的会话资料无法读取。')
    return { user: data.user, deviceId: data.deviceId, mode: data.mode, expiresAt: data.expiresAt }
  }

  async function refresh() {
    if (portable) return
    const ticket = ++sequence
    const response = await request('session', undefined, '')
    if (!response.ok && response.status !== 401) throw Error('会员服务暂不可用。')
    const reply: SessionReply = await response.json().catch(() => { throw Error('此地址尚未连接会员服务。') })
    if (ticket !== sequence) return
    if (reply.mode === 'local-test' || reply.mode === 'access') mode = reply.mode
    assign(response.ok ? decode(reply) : null)
  }

  async function login(alias: 'amber'|'indigo') {
    const ticket = ++sequence
    const res = await request('login', { alias }, '')
    if (!res.ok) throw Error('未能打开测试会员档案。')
    const next = decode(await res.json())
    if (ticket !== sequence) { await refresh(); return }
    assign(next)
    channel?.postMessage('changed')
  }

  function forget() {
    ++sequence
    assign(null)
    channel?.postMessage('changed')
  }

  async function authorized<T>(path: string, body?: object): Promise<T> {
    const owner = session?.user.id
    if (!owner) throw Error('请先打开会员档案。')
    const response = await request(path, body, owner)
    if (owner !== session?.user.id) throw Error('会员身份已更改。')
    if (response.status === 401 || response.status === 403) {
      forget()
      throw Error('会员会话已结束，请重新打开会员卡。')
    }
    if (!response.ok) throw Error(response.status === 429 ? '操作较频繁，请稍后再试。' : '档案室未完成此操作，请重试。')
    if (response.status === 204) return undefined as T
    return (await response.json()) as T
  }

  if (channel) channel.onmessage = () => {
    // Other tabs share the cookie. Mask the previous scope before any network request.
    ++sequence
    assign(null)
    void refresh().catch(() => {})
  }
  if (!portable) {
    window.addEventListener('club-session-invalid', () => {
      if (session) forget()
      void refresh().catch(() => {})
    })
    const recheck = () => { if (!document.hidden) void refresh().catch(() => {}) }
    document.addEventListener('visibilitychange', recheck)
    window.addEventListener('pageshow', event => { if (event.persisted) recheck() })
    window.addEventListener('online', recheck)
  }
  return { get session() { return session }, get mode() { return mode }, refresh, login, authorized, forget }
}
