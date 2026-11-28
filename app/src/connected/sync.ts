import { canonical, validCloudValue, type CloudValue, type Kind } from './projection'
import { describeRecord, keyOf, readRecords, reconcile, refOf, repositoryKey, writeRecord, type Change, type Records, type Ref } from './records'
import { currentMember, currentStorage, scopedKey, selectMember, storageFor } from './scope'

interface Operation extends Ref {opId:string; baseVersion:number; value:CloudValue}
interface Conflict {remote:CloudValue}
interface PendingWrite {key:string; before:CloudValue; after:CloudValue}
interface Book {
  version:1; enabled:boolean; cursor:number; heads:Record<string,Change>; conflicts:Record<string,Conflict>
  pending:Record<string,Operation>; imported:string[]; writes:PendingWrite[]
}
const journalKey = 'red-strings-connected-journal-1'
const backupKey = 'red-strings-connected-merge-backup-1'
function readBook(db: Storage): Book {
  const raw = db.getItem(journalKey)
  if (raw === null) return {version:1,enabled:false,cursor:0,heads:{},conflicts:{},pending:{},imported:[],writes:[]}
  const b = JSON.parse(raw) as Book
  if (b.version !== 1 || !Array.isArray(b.writes) || !b.heads || !b.pending || !b.conflicts || !Array.isArray(b.imported)) {
    throw Error('同步日志无法读取。请先导出本机资料。')
  }
  return b
}
function save(db:Storage,b:Book) {db.setItem(journalKey,JSON.stringify(b))}
function same(a:unknown,b:unknown) {return canonical(a) === canonical(b)}
// The account-specific journal records intent before primary keys change. A retry replays only unchanged rows.
function finishWrites(db:Storage,b:Book) {
  if (!b.writes.length) return
  const now = readRecords(db)
  for (const w of b.writes) {
    const existing = now[w.key] ?? null
    if (same(existing,w.before)) writeRecord(db,refOf(w.key),w.after)
    else if (!same(existing,w.after)) b.conflicts[w.key] = {remote:b.heads[w.key]?.value ?? w.after}
  }
  b.writes = []
  save(db,b)
}

let generation = 0, busy = false, message = '旅客资料保存在本机。'
let reviewed: {user:string; stamp:string} | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let controller = new AbortController()
function notify() {window.dispatchEvent(new Event('connected-status'))}
function invalidate() {
  generation++
  controller.abort()
  controller = new AbortController()
  clearTimeout(timer)
  busy = false
  reviewed = null
}
interface Session {user:string; generation:number; db:Storage; signal:AbortSignal}
function active(): Session {
  const user = currentMember()
  if (!user) throw Error('请先打开会员卡。')
  return {user,generation,db:currentStorage(),signal:controller.signal}
}
function check(s:Session) {
  if (s.generation !== generation || s.user !== currentMember()) throw Error('本次同步已停止。')
}
async function request(s:Session,path:string,body?:unknown) {
  check(s)
  const response = await fetch('/api/club/' + path,{
    method:body === undefined ? 'GET' : 'POST',credentials:'same-origin',cache:'no-store',signal:s.signal,
    headers:{'X-Club-Account':s.user,...(body === undefined ? {} : {'Content-Type':'application/json'})},
    ...(body === undefined ? {} : {body:JSON.stringify(body)}),
  })
  check(s)
  if (response.status === 401 || response.status === 403) {
    window.dispatchEvent(new Event('club-session-invalid'))
    throw Error('会员会话已失效，请重新登录。')
  }
  if (!response.ok) throw Error('云端暂不可用，资料仍在本机。')
  const data = await response.json()
  check(s)
  return data
}
function validChange(c:Change) {
  return c && Number.isSafeInteger(c.version) && c.version > 0 && Number.isSafeInteger(c.cursor) && c.cursor > 0 &&
    validCloudValue(c.kind,c.id,c.value)
}
async function page(s:Session,cursor:number) {
  const p = await request(s,'changes?cursor=' + cursor) as {changes:Change[];more:boolean;cursor:number}
  if (!Array.isArray(p.changes) || !p.changes.every(validChange) || !Number.isSafeInteger(p.cursor) || p.cursor < cursor ||
      typeof p.more !== 'boolean' || p.more && p.cursor <= cursor || p.changes.some(c => c.cursor <= cursor || c.cursor > p.cursor)) {
    throw Error('云端资料无法验证，已保留本机资料。')
  }
  return p
}
async function inventory(s:Session) {
  let cursor = 0
  const cloud:Record<string,Change> = {}
  for (;;) {
    const p = await page(s,cursor)
    for (const c of p.changes) cloud[keyOf(c)] = c
    cursor = p.cursor
    if (!p.more) break
  }
  const guest = readRecords(storageFor(null)), member = readRecords(s.db)
  return {guest,member,cloud,cursor,stamp:canonical([guest,member,cursor])}
}
function snapshot(local:Records) { return JSON.stringify({format:'red-strings.connected-backup',version:1,archives:Object.values(local).filter(v=>'drink' in v),pantry:local['pantry:profile'] ?? null},null,2) }

async function preview() {
  const s = active()
  const inv = await inventory(s)
  check(s)
  const local = {...inv.guest,...inv.member}
  reviewed = {user:s.user,stamp:inv.stamp}
  return {
    localArchives:Object.keys(local).filter(k => k.startsWith('archive:')).length,
    cloudArchives:Object.values(inv.cloud).filter(c => c.kind === 'archive' && c.value !== null).length,
    localPantry:Boolean(local['pantry:profile']),cloudPantry:Boolean(inv.cloud['pantry:profile']?.value),
    collisions:Object.keys(local).filter(k => inv.cloud[k] && !same(inv.cloud[k].value,local[k]) ||
      inv.member[k] && inv.guest[k] && !same(inv.member[k],inv.guest[k])).length,
  }
}
function observe(db:Storage,b:Book,c:Change,local:Records) {
  const key = keyOf(c), head = b.heads[key]
  if (head && head.version >= c.version) return
  const mine = local[key] ?? null
  // A tombstone from before first enrollment also requires an explicit decision to recreate.
  const result = !head && c.value === null && mine ? {ok:false as const} :
    reconcile(c,head?.value ?? null,mine,c.value)
  b.heads[key] = c
  if ((!result.ok || b.conflicts[key]) && !same(mine,c.value)) {
    b.conflicts[key] = {remote:c.value}
  } else {
    delete b.conflicts[key]
    const value = result.ok ? result.value : c.value
    if (!same(mine,value)) {
      b.writes.push({key,before:mine,after:value})
      if (value === null) delete local[key]
      else local[key] = value
    }
  }
}
async function pull(s:Session,b:Book) {
  for (;;) {
    const p = await page(s,b.cursor)
    check(s)
    const local = readRecords(s.db)
    for (const c of p.changes) observe(s.db,b,c,local)
    b.cursor = p.cursor
    save(s.db,b)
    finishWrites(s.db,b)
    if (!p.more) break
  }
}
function stage(db:Storage,b:Book) {
  const local = readRecords(db)
  for (const key of new Set([...Object.keys(local),...Object.keys(b.heads)])) {
    const value = local[key] ?? null, head = b.heads[key]
    if (b.pending[key] || b.conflicts[key] || same(value,head?.value ?? null)) continue
    b.pending[key] = {...refOf(key),value,opId:crypto.randomUUID(),baseVersion:head?.version ?? 0}
  }
  save(db,b)
}
async function push(s:Session,b:Book) {
  let invalid = 0
  // Individual operations isolate invalid records and keep even a large receipt below a batch's byte limit.
  for (const [key,op] of Object.entries(b.pending)) {
    if (b.conflicts[key]) {delete b.pending[key]; save(s.db,b); continue}
    const response = await request(s,'push',{operations:[op]})
    const r = response.results?.[0]
    if (r?.opId !== op.opId || !Number.isSafeInteger(r.version) || r.version < 0) throw Error('同步回执无法验证。')
    if (r.status === 'applied') {
      if (!b.heads[key] || b.heads[key].version < r.version) {
        b.heads[key] = {...refOf(key),value:op.value,version:r.version,cursor:b.cursor}
      }
    } else if (r.status === 'conflict' && validChange(r.change)) {
      observe(s.db,b,r.change,readRecords(s.db))
    } else if (r.status === 'invalid') { invalid++; continue }
    else throw Error('同步回执无法验证。')
    delete b.pending[key]
    save(s.db,b)
    finishWrites(s.db,b)
  }
  if (invalid) throw Error('部分资料未被接收，已保留待重试操作。')
}
async function locked<T>(s:Session,fn:()=>Promise<T>):Promise<T> {
  if (!navigator.locks) throw Error('此浏览器无法安全锁定同步日志，请继续使用本机酒柜。')
  return navigator.locks.request('red-strings-sync:' + s.user,async () => {check(s);return fn()})
}
async function run(s:Session,merge = false) {
  return locked(s,async () => {
    let b = readBook(s.db)
    if (!merge && !b.enabled) return
    busy = true; message = '正在核对两端资料…'; notify()
    try {
      finishWrites(s.db,b)
      if (merge) {
        const inv = await inventory(s)
        if (!reviewed || reviewed.user !== s.user || reviewed.stamp !== inv.stamp) throw Error('资料已经变化，请重新预览合并。')
        // Keep a recoverable copy of the pre-merge member workspace. Guest originals stay untouched.
        s.db.setItem(backupKey,snapshot(inv.member))
        for (const [key,value] of Object.entries(inv.guest)) {
          if (b.imported.includes(key)) continue
          if (!inv.member[key]) b.writes.push({key,before:null,after:value})
          else if (!same(inv.member[key],value)) {
            if ('drink' in value) {
              const id = crypto.randomUUID()
              b.writes.push({key:'archive:'+id,before:null,after:{...value,id}})
            } else {
              // Pantry constraints must never be silently unioned across two different owners/workspaces.
              throw Error('旅客与会员本机各有不同酒柜。请先导出两份酒柜，并在旅客或会员本机清理一份后重新预览。')
            }
          }
          b.imported.push(key)
        }
        b.enabled = true; save(s.db,b); finishWrites(s.db,b); reviewed = null
      }
      // First replay unacknowledged operations (including lost responses), then consume all newer revisions.
      await push(s,b)
      await pull(s,b)
      stage(s.db,b)
      await push(s,b)
      await pull(s,b)
      message = Object.keys(b.conflicts).length ? '有两份不同的修改，等待你选择。' : '收藏与酒柜已同步。'
    } catch (err) {
      if (s.generation === generation) message = err instanceof Error && err.name !== 'TypeError' ? err.message : '网络暂不可用，修改已保存在本机。'
      throw err
    } finally { if (s.generation === generation) {busy = false; notify()} }
  })
}
function schedule(delay = 500) {
  clearTimeout(timer)
  if (!currentMember()) return
  timer = setTimeout(() => { if (currentMember()) void sync().catch(()=>{}) },delay)
}
async function sync() {return run(active())}
function pause() {
  invalidate()
  const db = currentStorage(), b = readBook(db)
  b.enabled = false
  save(db,b)
  message = '同步已暂停。';notify()
}
function status() {
  const user = currentMember()
  try {
    const b = user ? readBook(currentStorage()) : null
    const entries = Object.entries(b?.conflicts ?? {})
    const local = entries.length ? readRecords(currentStorage()) : {}
    return {enabled:b?.enabled ?? false,busy,message,conflicts:entries.map(([key,c]) => {
      const ref = refOf(key)
      return {...ref,label:ref.kind === 'pantry' ? '私人酒柜' : ((local[key] ?? c.remote) as {drink?:{name:string}} | null)?.drink?.name ?? '收藏酒单',
        local:describeRecord(local[key] ?? null),remote:describeRecord(c.remote)}
    })}
  } catch { return {enabled:false,busy:false,message:'本机存储暂不可用。',conflicts:[]} }
}
async function resolve(kind:Kind,id:string,choice:'local'|'cloud') {
  const s = active()
  await locked(s,async () => {
    const b = readBook(s.db), key = keyOf({kind,id}), conflict = b.conflicts[key]
    if (!conflict) throw Error('这条冲突已经处理。')
    if (choice === 'cloud') b.writes.push({key,before:readRecords(s.db)[key] ?? null,after:conflict.remote})
    delete b.conflicts[key];delete b.pending[key];save(s.db,b);finishWrites(s.db,b)
  })
  await sync()
}
function clearLocal() {
  invalidate();currentStorage().clear()
  window.dispatchEvent(new Event('connected-clear-local'))
  window.dispatchEvent(new Event('connected-records'));window.dispatchEvent(new Event('pantry-updated'))
  message = '本机资料已清除。';notify()
}
async function restoreBackup() {
  pause()
  const s = active()
  await locked(s,async () => {
    const raw = s.db.getItem(backupKey)
    if (!raw) throw Error('没有可恢复的合并备份。')
    const p = JSON.parse(raw)
    if (p.format !== 'red-strings.connected-backup' || p.version !== 1 || !Array.isArray(p.archives) ||
        !p.archives.every((v: {id:string}) => v && validCloudValue('archive',v.id,v)) || !validCloudValue('pantry','profile',p.pantry)) throw Error('备份无法验证。')
    const now = readRecords(s.db), restored:Records = {}
    for (const row of p.archives) restored['archive:'+row.id] = row
    if (p.pantry) restored['pantry:profile'] = p.pantry
    const b = readBook(s.db)
    b.writes = [...new Set([...Object.keys(now),...Object.keys(restored)])].map(key=>({key,before:now[key]??null,after:restored[key]??null}))
    b.heads = {};b.pending = {};b.conflicts = {};b.cursor = 0;b.imported = []
    save(s.db,b);finishWrites(s.db,b)
    message = '本机已恢复至合并前，同步已暂停。';notify()
  })
}
export const connection = {
  setMember(id:string|null) {
    if (id === currentMember()) return
    invalidate();selectMember(id)
    message = id ? '会员资料保存在此设备。' : '旅客资料保存在本机。';notify()
    if (id) schedule()
  },
  preview, confirm:() => run(active(),true), pause,sync,status,resolve,clearLocal,restoreBackup,
  backup:() => currentStorage().getItem(backupKey),
  exportLocal:() => snapshot(readRecords(currentStorage())),
  async clearCloud() {
    pause()
    const s = active()
    await locked(s,async () => {
      await request(s,'delete-cloud',{confirm:true})
      const b = readBook(s.db)
      b.pending = {};b.conflicts = {};save(s.db,b)
      message = '云端收藏与酒柜已删除，本机资料已保留。';notify()
    })
  },
}
if (typeof window !== 'undefined') {
  window.addEventListener('online',()=>schedule(0))
  window.addEventListener('focus',()=>schedule())
  window.addEventListener('connected-local-write',e => {
    if (repositoryKey((e as CustomEvent<string>).detail)) schedule()
  })
  window.addEventListener('storage',e => {
    const key = scopedKey(e.key)
    if (key === journalKey) {
      if (!readBook(currentStorage()).enabled) invalidate()
      notify()
    }
    if (typeof key === 'string' && repositoryKey(key)) {
      if (key !== e.key) window.dispatchEvent(new StorageEvent('storage',{key}))
      schedule()
    }
  })
}
