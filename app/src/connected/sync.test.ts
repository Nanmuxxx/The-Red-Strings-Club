import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { connection } from './sync'
import { currentStorage, storageFor } from './scope'
import { readBackup } from './backup'
import { projectArchive, validCloudValue, type CloudValue } from './projection'
import { keyOf, type Change, type Ref } from './records'
import { buildDrinkSpec } from '../engines/recipe'
import { recommend, assess } from '../engines/advanced'
import { buildAdvancedSpec } from '../domain/mixology/spec'
import { archiveKey, createArchive } from '../services/storage/archive'
import { legacyKey } from '../services/storage/archive-migration'
import { type SavedDrink } from '../services/storage/archive-format'
import { emptyProfile, loadProfile, profileKey, storeProfile } from '../features/private-pantry/profile'

class TestStorage implements Storage {
  data = new Map<string,string>()
  get length() {return this.data.size}
  clear() {this.data.clear()}
  key(i:number) {return [...this.data.keys()][i] ?? null}
  getItem(k:string) {return this.data.get(k) ?? null}
  removeItem(k:string) {this.data.delete(k)}
  setItem(k:string,v:string) {this.data.set(k,v)}
}
const entry = {key:'rain' as const,chord:[0,10,0,0,0,0],alcohol:false,story:'合成的私人故事'}
const amounts = buildDrinkSpec(entry,'recommended').ingredients.map(i=>i.amount-1)
function row(id:string):SavedDrink {
  return {id,createdAt:'2026-01-01',drink:buildDrinkSpec({...entry,amounts},'final'),archiveVersion:3,
    annotation:{inscription:'用户题记',favorite:false,tags:[]},story:entry.story}
}
function put(record:SavedDrink,db = currentStorage()) {db.setItem(archiveKey+':'+record.id,JSON.stringify(record))}
function get(id:string) {return JSON.parse(currentStorage().getItem(archiveKey+':'+id) ?? 'null') as SavedDrink|null}
function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>(ok=>{resolve=ok})
  return {promise,resolve}
}
function cloud() {
  const entries = new Map<string,Change>(), receipts = new Map<string,number>()
  const uploads: string[] = [], operations: string[] = []
  let serial = 0
  const opts = {loseAck:false, reject:''}
  function change(ref:Ref,value:CloudValue) {
    const key = keyOf(ref)
    const c = {kind:ref.kind,id:ref.id,value,cursor:++serial,version:(entries.get(key)?.version ?? 0)+1}
    entries.set(key,c)
    return c
  }
  vi.stubGlobal('fetch',vi.fn(async (path:string,init:RequestInit) => {
    expect(new Headers(init.headers).get('X-Club-Account')).toBe('amber')
    if (path.includes('/changes?')) {
      const cursor = Number(path.split('=')[1])
      const changes = [...entries.values()].filter(c=>c.cursor>cursor).sort((a,b)=>a.cursor-b.cursor)
      return Response.json({changes,cursor:changes.at(-1)?.cursor ?? cursor,more:false})
    }
    const raw = String(init.body)
    uploads.push(raw)
    const results = []
    for (const op of JSON.parse(raw).operations) {
      operations.push(op.opId)
      const current = entries.get(keyOf(op))
      let result
      if (receipts.has(op.opId)) result = {status:'applied',version:receipts.get(op.opId)}
      else if (opts.reject === op.id) result = {status:'invalid',version:0}
      else if ((current?.version ?? 0) !== op.baseVersion) result = {status:'conflict',version:current?.version ?? 0,change:current}
      else {
        expect(validCloudValue(op.kind,op.id,op.value)).toBe(true)
        const c = change(op,op.value)
        receipts.set(op.opId,c.version)
        result = {status:'applied',version:c.version}
      }
      results.push({...result,opId:op.opId})
    }
    if (opts.loseAck) {opts.loseAck=false;throw TypeError('network')}
    return Response.json({results})
  }))
  return {change,entries,uploads,operations,opts}
}
beforeEach(()=>{
  vi.stubGlobal('window',Object.assign(new EventTarget(),{localStorage:new TestStorage()}))
  vi.stubGlobal('navigator',{locks:{request:async (_:string,fn:()=>unknown)=>fn()}})
})
afterEach(()=>{connection.setMember(null);vi.useRealTimers();vi.unstubAllGlobals()})
describe('consented, scoped cloud journal',()=>{
  it('preserves v1 actual pours and stories on device; no upload on login or preview; repeated merge is idempotent',async()=>{
    const local = row('old'), api = cloud()
    put(local)
    connection.setMember('amber')
    expect(get('old')).toBeNull()
    await connection.preview()
    expect(api.uploads).toHaveLength(0)
    await connection.confirm()
    expect(get('old')).toEqual(local)
    expect(api.entries.get('archive:old')?.value).toEqual(projectArchive(local))
    expect(api.uploads.join('')).not.toContain(entry.story)
    await connection.preview();await connection.confirm()
    expect(api.uploads).toHaveLength(1)
    connection.setMember('indigo');expect(get('old')).toBeNull()
    connection.setMember(null);expect(get('old')).toEqual(local)
    expect(currentStorage().getItem('red-strings-member:amber:'+archiveKey+':old')).toBeNull()
  })
  it('isolates volatile fallbacks by member and preserves the traveler originals through account switches',async()=>{
    Object.defineProperty(window,'localStorage',{configurable:true,get:()=>{throw Error('unavailable')}})
    const repo = createArchive()
    const r = row('volatile')
    expect(repo.save(r.id,r.drink,r.story)).toBe(false)
    const pantry = {...emptyProfile(),available:['apple']}
    expect(await storeProfile(pantry,null)).toBe(false)
    connection.setMember('amber')
    expect(repo.list().items).toHaveLength(0)
    expect(loadProfile().profile.available).toEqual([])
    connection.setMember(null)
    expect(repo.list().items[0].record.story).toBe(entry.story)
    expect(loadProfile().profile).toEqual(pantry)
    await expect(connection.clearLocal()).rejects.toThrow('unavailable')
    expect(repo.list().items).toHaveLength(0)
  })
  it('drops nested model lines, AI names and extension fields, retaining actual advanced amounts and formula id',()=>{
    const constraints = {allergens:[],excluded:[],available:['apple','soda'],adultConfirmed:false}
    const best = recommend(entry,{},constraints).candidates[0]
    const actual = best.lines.map((line,i)=>({...line,ml:line.ml-(i===0?3:0)}))
    const drink = buildAdvancedSpec(entry,{},constraints,best,actual,assess(best,actual,constraints))
    drink.narrative = {name:'夜窗',flavor:'静水',inscription:'合成题记',dialogue:'灯下的回忆'}
    drink.name = drink.narrative.name
    drink.storySummary = entry.story
    Object.assign(drink.estimatedFlavor,{internalStory:entry.story})
    const record = {...row('v2'),drink}
    const value = projectArchive(record)
    expect(validCloudValue('archive','v2',value)).toBe(true)
    expect(value.drink.id).toBe(drink.id)
    expect(value.drink.ingredients).toEqual(drink.ingredients)
    for (const privateText of [entry.story,'灯下的回忆','夜窗','internalStory']) expect(JSON.stringify(value)).not.toContain(privateText)
    expect(validCloudValue('archive','v2',record)).toBe(false)
  })
  it('refuses a stale preview without modifying either workspace',async()=>{
    const api = cloud();put(row('first'));connection.setMember('amber');await connection.preview()
    put(row('later'),storageFor(null))
    await expect(connection.confirm()).rejects.toThrow('重新预览')
    expect(get('first')).toBeNull();expect(api.uploads).toHaveLength(0)
  })
  it('prompts for pantry collisions and restores a full pre-merge private backup offline',async()=>{
    cloud()
    const guest = {...emptyProfile(),available:['apple']}, member = {...emptyProfile(),available:['orange']}
    currentStorage().setItem(profileKey,JSON.stringify(guest))
    connection.setMember('amber');put(row('member'));currentStorage().setItem(profileKey,JSON.stringify(member))
    expect((await connection.preview()).guestPantryConflict).toBe(true)
    await expect(connection.confirm()).rejects.toThrow('请选择')
    await connection.confirm('guest')
    expect(JSON.parse(currentStorage().getItem(profileKey)!).available).toEqual(['apple'])
    expect(readBackup(connection.backup()!)['archive:member']).toEqual(row('member'))
    currentStorage().removeItem(archiveKey+':member')
    await connection.restoreBackup()
    expect(JSON.parse(currentStorage().getItem(profileKey)!).available).toEqual(['orange'])
    expect(get('member')).toEqual(row('member'))
    expect(connection.status().enabled).toBe(false)
  })
  it('replays an unacknowledged operation with its original id even after a further local change',async()=>{
    const api = cloud();connection.setMember('amber');await connection.preview();await connection.confirm()
    put(row('saved'));api.opts.loseAck=true
    await expect(connection.sync()).rejects.toThrow()
    const changed = row('saved');changed.annotation!.tags=['第二次修改'];put(changed)
    await connection.sync()
    expect(api.operations[1]).toBe(api.operations[0])
    expect(api.entries.get('archive:saved')?.version).toBe(2)
    expect(api.entries.get('archive:saved')?.value).toEqual(projectArchive(changed))
  })
  it('merges independent annotation fields; same-field conflict requires choice; remote tombstone is not resurrected',async()=>{
    const api = cloud();connection.setMember('amber');const original = row('shared');put(original)
    await connection.preview();await connection.confirm()
    const r = {kind:'archive' as const,id:'shared'}
    const mine = structuredClone(original);mine.annotation!.favorite=true;put(mine)
    const remote = projectArchive(original);remote.annotation!.tags=['云端'];api.change(r,remote)
    await connection.sync()
    expect(get('shared')?.annotation).toMatchObject({favorite:true,tags:['云端']})
    const edit = get('shared')!;edit.annotation!.inscription='本机一行';put(edit)
    const external = projectArchive(edit);external.annotation!.inscription='异地一行';api.change(r,external)
    await connection.sync()
    expect(connection.status().conflicts[0]).toMatchObject({local:expect.stringContaining('本机一行'),remote:expect.stringContaining('异地一行')})
    await connection.resolve('archive','shared','cloud')
    expect(get('shared')?.story).toBe(entry.story);expect(get('shared')?.annotation!.inscription).toBe('异地一行')
    api.change(r,null);await connection.sync();await connection.sync()
    expect(connection.status().conflicts[0].local).toContain('本机私人故事')
    expect(api.entries.get('archive:shared')?.value).toBeNull()
    await connection.resolve('archive','shared','cloud')
    expect(get('shared')).toBeNull();expect(api.entries.get('archive:shared')?.value).toBeNull()
  })
  it('isolates an invalid upload and accepts other records, corrected future edits and incoming changes',async()=>{
    const api = cloud();connection.setMember('amber');await connection.preview();await connection.confirm()
    put(row('reject'));put(row('ok'));api.opts.reject='reject'
    await expect(connection.sync()).rejects.toThrow('部分')
    expect(api.entries.get('archive:ok')?.version).toBe(1)
    api.change({kind:'archive',id:'received'},projectArchive(row('received')))
    await expect(connection.sync()).rejects.toThrow('部分')
    expect(get('received')?.id).toBe('received')
    api.opts.reject='';await connection.sync();expect(api.entries.get('archive:reject')?.version).toBe(1)
  })
  it.each(['pause','clearLocal'] as const)('fences a late response and queued writer when a second tab requests %s before storage events arrive',async action=>{
    vi.useFakeTimers()
    const api = cloud()
    connection.setMember('amber');await connection.preview();await connection.confirm()
    // The second module instance has an independent controller, sharing only durable storage and a FIFO Web Lock.
    vi.resetModules()
    const other = (await import('./sync')).connection
    other.setMember('amber')
    vi.clearAllTimers()
    let tail = Promise.resolve<unknown>(undefined)
    vi.stubGlobal('navigator',{locks:{request:(_:string,fn:()=>unknown)=>{
      const task = tail.then(fn)
      tail = task.catch(()=>{})
      return task
    }}})
    const transport = fetch
    const entered = deferred(), release = deferred()
    api.change({kind:'archive',id:'late'},projectArchive(row('late')))
    vi.stubGlobal('fetch',async (path:string,init:RequestInit)=>{
      const response = await transport(path,init)
      entered.resolve();await release.promise
      return response
    })
    const pending = connection.sync()
    await entered.promise
    const writers = Promise.allSettled([pending,connection.sync()])
    const withdrawn = other[action]()
    release.resolve()
    expect((await writers).map(result=>result.status)).toEqual(['rejected','rejected'])
    await withdrawn
    expect(get('late')).toBeNull()
    expect(api.uploads).toHaveLength(0)
    expect(connection.status().enabled).toBe(false)
    if (action === 'clearLocal') expect(currentStorage().length).toBe(0)
    other.setMember(null)
  })
  it('aborts a stalled upload at its deadline and retries the original operation id',async()=>{
    vi.useFakeTimers()
    const api = cloud()
    connection.setMember('amber');await connection.preview();await connection.confirm()
    put(row('stalled'));vi.clearAllTimers()
    const transport = fetch, entered = deferred()
    let stalledId = ''
    vi.stubGlobal('fetch',async (path:string,init:RequestInit)=>{
      if (!path.endsWith('/push')) return transport(path,init)
      stalledId = JSON.parse(String(init.body)).operations[0].opId
      entered.resolve()
      return new Promise<Response>((_,reject)=>init.signal!.addEventListener('abort',()=>reject(init.signal!.reason),{once:true}))
    })
    const result = expect(connection.sync()).rejects.toThrow('超时')
    await entered.promise
    await vi.advanceTimersByTimeAsync(12_001)
    await result
    vi.stubGlobal('fetch',transport)
    await connection.sync()
    expect(api.operations).toEqual([stalledId])
    expect(api.entries.get('archive:stalled')?.version).toBe(1)
  })
  it('bounds UTF-8 request batches and retains oversized records without blocking the rest',async()=>{
    const api = cloud();connection.setMember('amber');await connection.preview();await connection.confirm()
    const over = row('over');over.drink.alternatives = ['原'.repeat(23000)];put(over)
    for (let i=0;i<36;i++) put(row('valid-'+i))
    await expect(connection.sync()).rejects.toThrow('部分')
    expect(api.entries.size).toBe(36)
    expect(api.uploads).toHaveLength(2)
    expect(api.uploads.every(body=>JSON.parse(body).operations.length<=32 && new TextEncoder().encode(body).length<256*1024)).toBe(true)
    expect(get('over')!.drink.alternatives[0]).toHaveLength(23000)
    put(row('over'));await connection.sync()
    expect(api.entries.get('archive:over')?.version).toBe(1)
  })
  it('removes an explicitly withdrawn story from legacy input, current record and its recoverable merge copy',async()=>{
    cloud();connection.setMember('amber');put(row('current'));await connection.preview();await connection.confirm()
    const repo = createArchive()
    await repo.eraseStory(repo.list().items.find(i=>i.record.id==='current')!)
    expect(get('current')?.story).toBeUndefined();expect(connection.backup()).not.toContain(entry.story)
    currentStorage().setItem(legacyKey,JSON.stringify([{...entry,amounts}]))
    await repo.eraseStory(repo.list().items.find(i=>i.legacyRow !== undefined)!)
    const legacy = repo.list().items.find(i=>i.legacyRow !== undefined)!
    expect(legacy.record.story).toBe('');expect(legacy.record.drink.ingredients.map(x=>x.amount)).toEqual(amounts)
  })
})
