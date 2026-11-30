export type MemberMode = 'local-test' | 'access'
export interface MemberSession {
  user: { id: string; name: string }
  deviceId: string
  mode: MemberMode
  expiresAt?: string
}
interface SessionReply { guest?: boolean; user?: MemberSession['user']; deviceId?: string; mode?: MemberMode|'guest-only'; expiresAt?: string }

export function createMemberAuth(portable: boolean, changed: (before: MemberSession|null, after: MemberSession|null) => void) {
  let session: MemberSession | null = null
  let mode: MemberMode | 'guest-only' | null = null
  let sequence = 0
  let timer = 0
  const tabKey = 'rsc-private-tab-v1'
  const activeDeviceKey = 'rsc-private-device-v1'
  const revocationPrefix = 'rsc-closed-device-v1:'
  function pendingRevocation(value: MemberSession) {
    try {
      const raw = localStorage.getItem(revocationPrefix + value.deviceId)
      return raw !== null && JSON.parse(raw).owner === value.user.id
    } catch { return false }
  }
  function hasPendingLogout() {
    try {
      let pending = false
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(revocationPrefix)) continue
        const item = JSON.parse(localStorage.getItem(key) ?? 'null')
        if (item && Number.isFinite(item.expires) && item.expires > Date.now()) pending = true
        else localStorage.removeItem(key)
      }
      return pending
    } catch { return false }
  }
  function remember(value: MemberSession|null) {
    try {
      if (value?.expiresAt) {
        sessionStorage.setItem(tabKey, JSON.stringify(value))
        localStorage.setItem(activeDeviceKey,value.deviceId)
      } else {
        sessionStorage.removeItem(tabKey)
      }
    } catch { /* Without browser storage the session remains memory-only. */ }
  }
  function clearSharedDevice() {
    try { localStorage.removeItem(activeDeviceKey) } catch { /* Storage is optional. */ }
  }
  function restoreOffline() {
    if (session) return
    try {
      const raw = sessionStorage.getItem(tabKey)
      if (!raw) return
      const known = decode(JSON.parse(raw))
      if (!pendingRevocation(known) && known.expiresAt && Date.parse(known.expiresAt) > Date.now() && localStorage.getItem(activeDeviceKey) === known.deviceId) {
        mode = known.mode
        assign(known)
      } else remember(null)
    } catch { remember(null) }
  }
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
    let response: Response
    try { response = await request('session?guest=1', undefined, '') }
    catch (error) { if (ticket === sequence) restoreOffline(); throw error }
    if (ticket !== sequence) return
    if (response.status >= 500) restoreOffline()
    // A gateway may deny an expired session with HTML or an empty body.
    // Mask member data immediately, even when the optional login-mode hint is unreadable.
    if (response.status === 401 || response.status === 403) {
      clearSharedDevice()
      remember(null)
      assign(null)
      const hint: SessionReply | null = await response.json().catch(() => null)
      if (ticket === sequence && (hint?.mode === 'local-test' || hint?.mode === 'access')) mode = hint.mode
      return
    }
    if (!response.ok) throw Error('会员服务暂不可用。')
    const reply: SessionReply = await response.json().catch(() => { throw Error('此地址尚未连接会员服务。') })
    if (ticket !== sequence) return
    if (response.ok && reply.guest === true && reply.mode === 'guest-only') {
      mode = 'guest-only'
      clearSharedDevice()
      remember(null)
      assign(null)
      return
    }
    if (reply.mode === 'local-test' || reply.mode === 'access') mode = reply.mode
    // A fresh guest gets a read-only handshake. Older servers answer the same query with 401.
    const guest = reply.guest === true && (reply.mode === 'local-test' || reply.mode === 'access')
    const next = response.ok && !guest ? decode(reply) : null
    if (next && pendingRevocation(next)) {
      // Never expose this workspace, even when the cookie survived an offline sign-out.
      remember(null)
      assign(null)
      // A different cookie can arrive between GET and POST. Revoke only the recorded device.
      const result = await request('revoke', {deviceId:next.deviceId}, next.user.id)
      if (result.ok || result.status === 401) {
        localStorage.removeItem(revocationPrefix + next.deviceId)
        if (ticket === sequence) changed(null,null)
      } else throw Error('本机已退出，服务端撤销仍待确认。')
      return
    }
    if (next) {
      // A replacement login can also settle an old device's queued sign-out for this same member.
      // The authenticated API verifies the expected owner and deletes only the named device.
      let devices: string[] = []
      try {
        devices = Object.keys(localStorage).filter(k => k.startsWith(revocationPrefix))
          .map(k => k.slice(revocationPrefix.length))
          .filter(deviceId => deviceId !== next.deviceId && pendingRevocation({...next,deviceId}))
      } catch { /* Memory-only sessions have no persisted queue. */ }
      for (const deviceId of devices) {
        const result = await request('revoke',{deviceId},next.user.id)
        if (ticket !== sequence) return
        if (result.ok) localStorage.removeItem(revocationPrefix + deviceId)
      }
    } else clearSharedDevice()
    remember(next)
    assign(next)
  }

  async function login(alias: 'amber'|'indigo') {
    const ticket = ++sequence
    const res = await request('login', { alias }, '')
    if (!res.ok) throw Error('未能打开测试会员档案。')
    const next = decode(await res.json())
    if (ticket !== sequence) { await refresh(); return }
    remember(next)
    assign(next)
    channel?.postMessage('changed')
  }

  function forget() {
    ++sequence
    clearSharedDevice()
    remember(null)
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

  async function logout() {
    const closing = session
    if (!closing) return
    try {
      const expires = closing.expiresAt ? Date.parse(closing.expiresAt) : NaN
      if (!Number.isFinite(expires)) throw Error()
      localStorage.setItem(revocationPrefix + closing.deviceId,JSON.stringify({owner:closing.user.id,expires}))
    } catch {
      // When durable storage is unavailable, an acknowledged server revocation still signs out safely.
      if (!navigator.onLine) throw Error('浏览器无法保存离线退出记录。请联网后退出或关闭本浏览器的全部私人窗口。')
      await authorized('revoke',{deviceId:closing.deviceId})
    }
    forget()
    if (navigator.onLine) void refresh().catch(() => {})
  }
  function otherTabChanged() {
    // Other tabs share the cookie. Mask the previous scope before any network request.
    ++sequence
    remember(null)
    assign(null)
    void refresh().catch(() => {})
  }
  if (channel) channel.onmessage = otherTabChanged
  if (!portable) {
    window.addEventListener('storage', event => {
      if ((event.key === activeDeviceKey || event.key === null) && session && event.newValue !== session.deviceId) otherTabChanged()
    })
    if (!navigator.onLine) queueMicrotask(restoreOffline)
    window.addEventListener('club-session-invalid', () => {
      if (session) forget()
      void refresh().catch(() => {})
    })
    const recheck = () => { if (!document.hidden) void refresh().catch(() => {}) }
    document.addEventListener('visibilitychange', recheck)
    window.addEventListener('pageshow', event => { if (event.persisted) recheck() })
    window.addEventListener('online', recheck)
  }
  return { get session() { return session }, get mode() { return mode }, refresh, login, authorized, forget, logout, hasPendingLogout }
}
