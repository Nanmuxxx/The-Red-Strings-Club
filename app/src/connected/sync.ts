import { backupKey, snapshot, readBackup, forgetBackup } from './backup'
import { legacyKey, archiveKey } from '../services/storage/archive-migration'
import { type SavedDrink } from '../services/storage/archive-format'
import { canonical, projectArchive, validCloudValue, type CloudValue, type Kind } from './projection'
import { describeRecord, keyOf, readRecords, readOriginal, reconcile, refOf, repositoryKey, writeRecord, type Change, type Records, type Ref } from './records'
import { currentMember, currentStorage, scopedKey, selectMember, storageFor } from './scope'

interface Operation extends Ref {opId:string; baseVersion:number; value:CloudValue}
interface Conflict {remote:CloudValue}
interface PendingWrite {key:string; before:CloudValue; after:CloudValue; original?:SavedDrink}
interface Book {
  version:1; enabled:boolean; epoch?:string; cursor:number; heads:Record<string,Change>; conflicts:Record<string,Conflict>
  pending:Record<string,Operation>; imported:string[]; writes:PendingWrite[]
}
const journalKey = 'red-strings-connected-journal-1'
const epochKey = 'red-strings-sync-consent-epoch'
const requestDeadlineMs = 12_000
function readBook(db: Storage): Book {
  const raw = db.getItem(journalKey)
  if (raw === null) return {version:1,enabled:false,cursor:0,heads:{},conflicts:{},pending:{},imported:[],writes:[]}
  const b = JSON.parse(raw) as Book
  if (b.version !== 1 || !Array.isArray(b.writes) || !b.heads || !b.pending || !b.conflicts || !Array.isArray(b.imported)) {
    throw Error('同步日志无法读取。请先导出本机资料。')
  }
  return b
}
function save(s:Session,b:Book) {check(s);s.db.setItem(journalKey,JSON.stringify(b))}
function same(a:unknown,b:unknown) {return canonical(a) === canonical(b)}
// The account-specific journal records intent before primary keys change. A retry replays only unchanged rows.
function finishWrites(s:Session,b:Book) {
  const db = s.db
  if (!b.writes.length) return
  const now = readRecords(db)
  for (const w of b.writes) {
    const existing = now[w.key] ?? null
    if (same(existing,w.before)) {
      check(s)
      writeRecord(db,refOf(w.key),w.after,w.original)
      if (w.after) now[w.key] = w.after
      else delete now[w.key]
    }
    else if (!same(existing,w.after)) b.conflicts[w.key] = {remote:b.heads[w.key]?.value ?? w.after}
  }
  b.writes = []
  save(s,b)
}

let generation = 0, busy = false, message = '旅客资料保存在本机。'
let reviewed: {user:string; stamp:string; epoch:string} | null = null
let knownEpoch: string | null = null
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
  knownEpoch = null
}
interface Session {user:string; generation:number; db:Storage; signal:AbortSignal; epoch:string}
function active(rotate = false): Session {
  const user = currentMember()
  if (!user) throw Error('请先打开会员卡。')
  const db = currentStorage(), prior = db.getItem(epochKey)
  const epoch = rotate || !prior ? crypto.randomUUID() : prior
  if (epoch !== prior) db.setItem(epochKey,epoch)
  knownEpoch = epoch
  return {user,generation,db,signal:controller.signal,epoch}
}
function check(s:Session) {
  if (s.generation !== generation || s.user !== currentMember() || s.db.getItem(epochKey) !== s.epoch) {
    throw Error('本次同步已停止。')
  }
}
async function request(s:Session,path:string,body?:unknown) {
  check(s)
  const transport = new AbortController()
  const cancel = () => transport.abort(s.signal.reason)
  s.signal.addEventListener('abort',cancel,{once:true})
  const timeout = setTimeout(() => transport.abort(Error('云端请求超时，操作可稍后重试。')),requestDeadlineMs)
  try {
    const response = await fetch('/api/club/' + path,{
      method:body === undefined ? 'GET' : 'POST',credentials:'same-origin',cache:'no-store',signal:transport.signal,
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
  } finally {
    clearTimeout(timeout)
    s.signal.removeEventListener('abort',cancel)
  }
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
  const guestDb = storageFor(null)
  const guest = readRecords(guestDb), member = readRecords(s.db)
  const originals = readOriginal(guestDb), before = readOriginal(s.db)
  return {guest,member,originals,before,cloud,cursor,stamp:canonical([originals,before,cursor])}
}
async function preview() {
  const s = active()
  const inv = await inventory(s)
  check(s)
  const imported = readBook(s.db).imported
  const guest = Object.fromEntries(Object.entries(inv.guest).filter(([key]) => !imported.includes(key)))
  const local = {...guest,...inv.member}
  const distinct = Object.keys(guest).filter(key => key.startsWith('archive:') && inv.member[key] && !same(inv.member[key],guest[key])).length
  const rawLegacy = JSON.parse(storageFor(null).getItem(legacyKey) ?? '[]')
  if (!Array.isArray(rawLegacy)) throw Error('初赛输入存档无法读取，请先检查备份。')
  reviewed = {user:s.user,stamp:inv.stamp,epoch:s.epoch}
  return {
    legacyLocalOnly:rawLegacy.length,
    guestPantryConflict: !imported.includes('pantry:profile') && Boolean(inv.member['pantry:profile'] && inv.guest['pantry:profile'] && !same(inv.member['pantry:profile'],inv.guest['pantry:profile'])),
    localArchives:Object.keys(local).filter(k => k.startsWith('archive:')).length + distinct,
    cloudArchives:Object.values(inv.cloud).filter(c => c.kind === 'archive' && c.value !== null).length,
    localPantry:Boolean(local['pantry:profile']),cloudPantry:Boolean(inv.cloud['pantry:profile']?.value),
    collisions:Object.keys(local).filter(k => inv.cloud[k] && !same(inv.cloud[k].value,local[k]) ||
      inv.member[k] && guest[k] && !same(inv.member[k],guest[k])).length,
  }
}
function observe(db:Storage,b:Book,c:Change,local:Records) {
  const key = keyOf(c), head = b.heads[key]
  if (head && head.version >= c.version) return
  const mine = local[key] ?? null
  // A tombstone from before first enrollment also requires an explicit decision to recreate.
  const original = c.kind === 'archive' && mine ? JSON.parse(db.getItem(archiveKey + ':' + c.id) ?? 'null') as SavedDrink|null : null
  const privateContent = original?.story || original && original.drink.schemaVersion !== '1.0' && original.drink.narrative
  const differentRecipe = original && c.value && 'drink' in c.value && original.drink.id !== c.value.drink.id
  // The server has no copy of a device-only story. Require a decision before applying a tombstone to it.
  const result = (c.value === null && mine && (!head || privateContent)) || differentRecipe ? {ok:false as const} :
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
    save(s,b)
    finishWrites(s,b)
    if (!p.more) break
  }
}
function stage(s:Session,b:Book) {
  const db = s.db
  const local = readRecords(db)
  for (const key of new Set([...Object.keys(local),...Object.keys(b.heads)])) {
    const value = local[key] ?? null, head = b.heads[key]
    if (b.pending[key] || b.conflicts[key] || same(value,head?.value ?? null)) continue
    b.pending[key] = {...refOf(key),value,opId:crypto.randomUUID(),baseVersion:head?.version ?? 0}
  }
  save(s,b)
}
async function push(s:Session,b:Book) {
  const invalid: string[] = []
  const encoder = new TextEncoder()
  const batches: Operation[][] = []
  let batch: Operation[] = [], bytes = 0
  for (const [key,op] of Object.entries(b.pending)) {
    if (b.conflicts[key]) {delete b.pending[key]; continue}
    if (encoder.encode(JSON.stringify(op.value)).length > 64 * 1024) {
      invalid.push(key)
      delete b.pending[key]
      continue
    }
    const size = encoder.encode(JSON.stringify(op)).length + 1
    if (batch.length === 32 || bytes + size > 240 * 1024) {
      batches.push(batch);batch = [];bytes = 0
    }
    batch.push(op);bytes += size
  }
  if (batch.length) batches.push(batch)
  save(s,b)
  for (const operations of batches) {
    const response = await request(s,'push',{operations})
    if (!Array.isArray(response.results) || response.results.length !== operations.length) throw Error('同步回执不完整。')
    for (const [i,op] of operations.entries()) {
      const key = keyOf(op), r = response.results[i]
      if (r?.opId !== op.opId || !Number.isSafeInteger(r.version) || r.version < 0) throw Error('同步回执无法验证。')
      if (r.status === 'applied') {
        if (!b.heads[key] || b.heads[key].version < r.version) {
          b.heads[key] = {...refOf(key),value:op.value,version:r.version,cursor:b.cursor}
        }
      } else if (r.status === 'conflict' && validChange(r.change)) {
        observe(s.db,b,r.change,readRecords(s.db))
      } else if (r.status === 'invalid') invalid.push(key)
      else throw Error('同步回执无法验证。')
      delete b.pending[key]
    }
    save(s,b)
    finishWrites(s,b)
  }
  return invalid
}
async function locked<T>(s:Session,fn:()=>Promise<T>):Promise<T> {
  if (!navigator.locks) throw Error('此浏览器无法安全锁定同步日志，请继续使用本机酒柜。')
  return navigator.locks.request('red-strings-sync:' + s.user,async () => {check(s);return fn()})
}
async function run(s:Session,merge = false,pantryChoice?:'guest'|'member') {
  return locked(s,async () => {
    const b = readBook(s.db)
    if (!merge && (!b.enabled || b.epoch !== s.epoch)) return
    busy = true; message = '正在核对两端资料…'; notify()
    try {
      finishWrites(s,b)
      if (merge) {
        const inv = await inventory(s)
        check(s)
        if (!reviewed || reviewed.user !== s.user || reviewed.epoch !== s.epoch || reviewed.stamp !== inv.stamp) throw Error('资料已经变化，请重新预览合并。')
        // Keep a recoverable copy of the pre-merge member workspace. Guest originals stay untouched.
        s.db.setItem(backupKey,snapshot(inv.before))
        for (const [key,value] of Object.entries(inv.guest)) {
          if (b.imported.includes(key)) continue
          const original = inv.originals[key]
          if (!inv.member[key]) b.writes.push({key,before:null,after:value,...('drink' in original ? {original} : {})})
          else if (!same(inv.member[key],value)) {
            if ('drink' in value) {
              const id = crypto.randomUUID()
              b.writes.push({key:'archive:'+id,before:null,after:{...value,id},original:{...original as SavedDrink,id}})
            } else {
              // Pantry constraints must never be silently unioned across two different owners/workspaces.
              if (!pantryChoice) throw Error('请选择合并时使用哪一份本机酒柜。')
              if (pantryChoice === 'guest') b.writes.push({key,before:inv.member[key],after:value})
            }
          }
          b.imported.push(key)
        }
        b.enabled = true; b.epoch = s.epoch; save(s,b); finishWrites(s,b); reviewed = null
      }
      // First replay unacknowledged operations (including lost responses), then consume all newer revisions.
      await push(s,b)
      await pull(s,b)
      stage(s,b)
      const rejected = await push(s,b)
      await pull(s,b)
      if (rejected.length) throw Error('部分资料未被接收，本机内容保留。请检查后重试。')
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
async function sync() {
  if (!currentMember() || !readBook(currentStorage()).enabled) return
  return run(active())
}
async function pause() {
  invalidate()
  // Publish withdrawal before joining the lock, including when the previous holder is waiting on a response.
  const s = active(true)
  await locked(s,async () => {
    const b = readBook(s.db)
    b.enabled = false; b.epoch = s.epoch
    save(s,b)
    message = '同步已暂停。';notify()
  })
  return s
}
function status() {
  const user = currentMember()
  try {
    const b = user ? readBook(currentStorage()) : null
    const entries = Object.entries(b?.conflicts ?? {})
    const local = entries.length ? readRecords(currentStorage()) : {}
    return {enabled:Boolean(b?.enabled && b.epoch && b.epoch === currentStorage().getItem(epochKey)),busy,message,conflicts:entries.map(([key,c]) => {
      const ref = refOf(key)
      return {...ref,label:ref.kind === 'pantry' ? '私人酒柜' : ((local[key] ?? c.remote) as {drink?:{name:string}} | null)?.drink?.name ?? '收藏酒单',
        local:describeRecord(local[key] ?? null) + (ref.kind === 'archive' && JSON.parse(currentStorage().getItem(archiveKey + ':' + ref.id) ?? 'null')?.story ? ' · 附本机私人故事' : ''),remote:describeRecord(c.remote)}
    })}
  } catch { return {enabled:false,busy:false,message:'本机存储暂不可用。',conflicts:[]} }
}
async function resolve(kind:Kind,id:string,choice:'local'|'cloud') {
  const s = active()
  await locked(s,async () => {
    const b = readBook(s.db), key = keyOf({kind,id}), conflict = b.conflicts[key]
    if (!conflict) throw Error('这条冲突已经处理。')
    if (choice === 'cloud') b.writes.push({key,before:readRecords(s.db)[key] ?? null,after:conflict.remote})
    delete b.conflicts[key];delete b.pending[key];save(s,b);finishWrites(s,b)
  })
  await sync()
}
async function clearLocal() {
  const owner = currentMember()
  invalidate()
  let erased = false
  try {
    if (owner && navigator.locks) {
      const s = active(true)
      // No member namespace is erased while an older writer can still commit to it.
      await navigator.locks.request('red-strings-sync:' + owner,() => {
        if (s.db.getItem(epochKey) !== s.epoch) throw Error('本机资料操作已变更，请重新确认。')
        s.db.clear()
      })
    } else currentStorage().clear()
    erased = true
  } finally {
    window.dispatchEvent(new CustomEvent('connected-clear-local',{detail:owner}))
    if (currentMember() === owner) {
      window.dispatchEvent(new Event('connected-records'));window.dispatchEvent(new Event('pantry-updated'))
      message = erased ? '本机资料已清除。' : '会话暂存已清除，请重新检查本机存储。'
      notify()
    }
  }
}
async function restoreBackup() {
  const s = await pause()
  await locked(s,async () => {
    const raw = s.db.getItem(backupKey)
    if (!raw) throw Error('没有可恢复的合并备份。')
    const now = readRecords(s.db), restored = readBackup(raw)
    const b = readBook(s.db)
    b.writes = [...new Set([...Object.keys(now),...Object.keys(restored)])].map(key => {
      const original = restored[key]
      return {key,before:now[key] ?? null,after:original && 'drink' in original ? projectArchive(original) : original ?? null,
        ...(original && 'drink' in original ? {original} : {})}
    })
    b.heads = {};b.pending = {};b.conflicts = {};b.cursor = 0;b.imported = []
    save(s,b);finishWrites(s,b)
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
  preview, confirm:(pantryChoice?:'guest'|'member') => run(active(),true,pantryChoice), pause:async () => {await pause()},sync,status,resolve,clearLocal,restoreBackup,
  backup:() => currentStorage().getItem(backupKey),
  eraseBackupStories:(id?:string) => {reviewed = null; forgetBackup(currentStorage(),id)},
  exportLocal:() => snapshot(readRecords(currentStorage())),
  async clearCloud() {
    const s = await pause()
    await locked(s,async () => {
      await request(s,'delete-cloud',{confirm:true})
      const b = readBook(s.db)
      b.pending = {};b.conflicts = {};save(s,b)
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
    if (key === epochKey && knownEpoch !== null && currentStorage().getItem(epochKey) !== knownEpoch) invalidate()
    if (key === journalKey || key === epochKey) notify()
    if (typeof key === 'string' && repositoryKey(key)) {
      if (key !== e.key && key === 'red-strings-private-pantry-v1') window.dispatchEvent(new Event('pantry-updated'))
      schedule()
    }
  })
}
