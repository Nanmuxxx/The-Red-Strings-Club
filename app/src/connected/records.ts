import { parseProfile, profileKey, type PantryProfile } from '../features/private-pantry/profile'
import { archiveKey, forgetMigrationCopy } from '../services/storage/archive-migration'
import { savedDrink, type SavedDrink } from '../services/storage/archive-format'
import { canonical, projectArchive, type CloudValue, type Kind } from './projection'

export interface Ref { kind: Kind; id: string }
export interface Change extends Ref { version: number; value: CloudValue; cursor: number }
export type Records = Record<string, Exclude<CloudValue,null>>
export const keyOf = ({kind,id}: Ref) => kind + ':' + id
export const refOf = (key: string): Ref => ({kind:key.startsWith('archive:') ? 'archive' : 'pantry',id:key.slice(key.indexOf(':') + 1)})
export function repositoryKey(key: string) { return key.startsWith(archiveKey + ':') || key === profileKey }
export function readOriginal(db: Storage): Records {
  const records: Records = {}
  for (let i = 0; i < db.length; i++) {
    const key = db.key(i)
    if (!key || !repositoryKey(key)) continue
    const raw = db.getItem(key)
    if (!raw) throw Error('本机资料无法读取，请检查备份。')
    if (key === profileKey) records['pantry:profile'] = parseProfile(raw)
    else {
      const row: unknown = JSON.parse(raw)
      if (!savedDrink(row) || key !== archiveKey + ':' + row.id) throw Error('本机收藏无法验证，请先处理存档。')
      records['archive:' + row.id] = row
    }
  }
  return records
}
export function readRecords(db: Storage): Records {
  return Object.fromEntries(Object.entries(readOriginal(db)).map(([k,v]) => [k,'drink' in v ? projectArchive(v) : v]))
}
export function writeRecord(db: Storage, ref: Ref, value: CloudValue, original?: SavedDrink) {
  const key = ref.kind === 'pantry' ? profileKey : archiveKey + ':' + ref.id
  if (value === null) {
    if (ref.kind === 'archive') forgetMigrationCopy(db,key)
    db.removeItem(key)
  } else if (ref.kind === 'archive') {
    const row = value as SavedDrink
    const previous: unknown = JSON.parse(db.getItem(key) ?? 'null')
    // A remote annotation change cannot replace a device-only story or AI naming.
    const next = original ?? (savedDrink(previous) && canonical(projectArchive(previous).drink) === canonical(row.drink)
      ? {...row,drink:previous.drink,...(previous.story ? {story:previous.story} : {})} : row)
    db.setItem(key,JSON.stringify(next))
  } else db.setItem(key,JSON.stringify(value))
  if (ref.kind === 'pantry') window.dispatchEvent(new Event('pantry-updated'))
  window.dispatchEvent(new Event('connected-records'))
}
const same = (a: unknown,b: unknown) => canonical(a) === canonical(b)
export function reconcile(ref: Ref, base: CloudValue, local: CloudValue, remote: CloudValue): {ok:true;value:CloudValue}|{ok:false} {
  if (same(local,remote) || same(local,base)) return {ok:true,value:remote}
  if (same(remote,base)) return {ok:true,value:local}
  if (ref.kind !== 'archive' || !base || !local || !remote) return {ok:false}
  const [ancestor, mine, theirs] = [base,local,remote] as SavedDrink[]
  if (![mine,theirs].every(row => row.createdAt === ancestor.createdAt && same(row.drink,ancestor.drink)) ||
    !ancestor.annotation || !mine.annotation || !theirs.annotation) return {ok:false}
  const result = {...theirs,annotation:{...theirs.annotation}}
  for (const field of ['inscription','favorite','tags'] as const) {
    if (same(mine.annotation[field],ancestor.annotation[field])) continue
    if (!same(theirs.annotation[field],ancestor.annotation[field]) && !same(mine.annotation[field],theirs.annotation[field])) return {ok:false}
    Object.assign(result.annotation,{[field]:mine.annotation[field]})
  }
  return {ok:true,value:result}
}
export function describeRecord(value: CloudValue) {
  if (!value) return '已删除'
  if ('drink' in value) {
    const a = value.annotation!
    return [value.drink.name, a.favorite ? '喜爱' : '未标喜爱', a.tags.join('、'), a.inscription || '无题记'].filter(Boolean).join(' · ')
  }
  const p: PantryProfile = value
  return ['原料 ' + (p.available.join('、') || '无'),'常用 ' + (p.frequent.join('、') || '无'),
    '不喜 ' + (p.disliked.join('、') || '无'), '排除 ' + (p.excluded.join('、') || '无'),
    '过敏原 ' + (p.allergens.join('、') || '无'),'工具 ' + (p.tools.join('、') || '无'),
    '口味 ' + JSON.stringify(p.tastePreferences), p.zeroOnly ? '无酒精' : '显示含酒精选项'].join(' · ')
}
