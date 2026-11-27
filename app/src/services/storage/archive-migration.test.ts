import { describe, expect, it } from 'vitest'
import { buildDrinkSpec } from '../../engines/recipe'
import { archiveKey, archiveMigration, forgetMigrationCopy, journalKey, legacyKey } from './archive-migration'
import { createArchive } from './archive'

function setup() {
  const values = new Map<string,string>()
  let failAt = ''
  const storage: Storage = {
    get length() { return values.size },
    key: i => [...values.keys()][i] ?? null,
    getItem: k => values.get(k) ?? null,
    setItem(k,v) { if (k === failAt) throw Error('模拟存储不足'); values.set(k,v) },
    removeItem: k => { values.delete(k) }, clear: () => values.clear(),
  }
  const entry = { key:'spark' as const, alcohol:false, story:'' }
  const amounts = buildDrinkSpec(entry,'recommended').ingredients.map(p => p.amount - 1)
  const drink = buildDrinkSpec({ ...entry, amounts },'final')
  drink.name = '旧名'
  drink.steps = ['保存时的做法。']
  drink.ingredients[0].name = '保存时的瓶名'
  const row = (id: string) => JSON.stringify({ id, createdAt:'2025-01-01', drink, story:'保存时主动附入的原文' })
  const key = (id: string) => archiveKey + ':' + id
  values.set(key('one'),row('one'))
  values.set(key('two'),row('two'))
  values.set(legacyKey,JSON.stringify([{key:'rain',alcohol:false,story:'初赛的酒馆来访者'}]))
  values.set(key('damaged'),'{')
  values.set(key('unknown'),JSON.stringify({archiveVersion:44}))
  const migration = archiveMigration(() => storage, fn => Promise.resolve().then(fn), value => !!value)
  return { migration, values, key, row, fail: (which: string) => { failAt = which }, storage }
}
describe('consented v3 local archive migration', () => {
  it('previews without writes, backs up first, upgrades once and quarantines unreadable input separately', async () => {
    const {migration, values, row, key} = setup(), old = new Map(values)
    const preview = migration.preview()
    expect(preview.rows).toHaveLength(2)
    expect(preview.quarantine).toHaveLength(2)
    expect(values).toEqual(old)
    expect(await migration.migrate(preview)).toBe(2)
    expect(await migration.migrate(preview)).toBe(0)
    for (const id of ['one','two']) {
      const after = JSON.parse(values.get(key(id))!)
      expect(after).toMatchObject(JSON.parse(row(id)))
      expect(after.archiveVersion).toBe(3)
    }
    expect(migration.backup()).toEqual(preview)
    expect(values.get(key('damaged'))).toBe('{')
    expect(values.get(legacyKey)).toBe(old.get(legacyKey))
    expect(await migration.restore(preview)).toEqual({restored:2, retained:0})
    expect(values).toEqual(old)
  })
  it('aborts before writes if the backup cannot fit or the preview has become stale', async () => {
    const {migration, values, key, fail} = setup(), old = new Map(values)
    const p = migration.preview()
    fail(journalKey)
    await expect(migration.migrate(p)).rejects.toThrow()
    expect(values).toEqual(old)
    fail('')
    values.delete(key('two'))
    await expect(migration.migrate(p)).rejects.toThrow('重新预览')
    expect(values.has(journalKey)).toBe(false)
  })
  it('recovers a partially completed upgrade from the durable journal without duplicate entries', async () => {
    const {migration, values, key, fail} = setup(), before = new Map(values)
    const p = migration.preview()
    fail(key('two'))
    await expect(migration.migrate(p)).rejects.toThrow()
    expect(migration.backup()).toEqual(p)
    expect(JSON.parse(values.get(key('one'))!).archiveVersion).toBe(3)
    fail('')
    expect(await migration.migrate(migration.backup()!)).toBe(1)
    await migration.restore(p)
    expect(values).toEqual(before)
  })
  it('keeps post-upgrade edits and never resurrects post-upgrade deletions', async () => {
    const {migration, values, key} = setup(), p = migration.preview()
    await migration.migrate(p)
    const changed = JSON.parse(values.get(key('one'))!)
    changed.annotation.inscription = '后来写下的字'
    values.set(key('one'),JSON.stringify(changed))
    values.delete(key('two'))
    expect(await migration.restore(p)).toEqual({restored:0,retained:2})
    expect(values.has(key('two'))).toBe(false)
    expect(JSON.parse(values.get(key('one'))!).annotation.inscription).toBe('后来写下的字')
    await migration.discard(p)
    expect(migration.backup()).toBeNull()
  })
  it('isolates malformed original inputs without promoting or altering the source array', () => {
    const {values,migration} = setup()
    values.set(legacyKey,'[null]')
    expect(migration.preview().quarantine).toContainEqual({key:legacyKey,position:0,raw:'null'})
    expect(values.get(legacyKey)).toBe('[null]')
  })
  it('removes a withdrawn story from the retained migration copy',async () => {
    const {storage,migration,key} = setup(), p = migration.preview()
    await migration.migrate(p)
    forgetMigrationCopy(storage,key('one'))
    expect(migration.backup()?.rows.map(r => r.key)).toEqual([key('two')])
  })
  it('requires migration before editing an old receipt and never writes on listing',async () => {
    const {storage,values,key} = setup(), before = new Map(values)
    const archive = createArchive(() => storage), item = archive.list().items.find(i => i.record.id === 'one')!
    await expect(archive.edit(item,{favorite:true})).rejects.toThrow('升级')
    expect(values.get(key('one'))).toBe(before.get(key('one')))
    expect(values.has(journalKey)).toBe(false)
  })
})
