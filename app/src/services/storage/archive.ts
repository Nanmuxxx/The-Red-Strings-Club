import { forgetBackup } from '../../connected/backup'
import { currentMember, currentStorage } from '../../connected/scope'
import type { AnyDrinkSpec } from '../../domain/mixology/spec'
import { blankAnnotation, record as object, savedDrink, toArchiveRow, validAnnotation, type Annotation, type SavedDrink } from './archive-format'
export type { SavedDrink } from './archive-format'
import {
  buildDrinkSpec,
  menu,
  validLevels,
  type Entry,
} from '../../engines'

import { archiveMigration, archiveKey, forgetMigrationCopy, legacyKey } from './archive-migration'
export { archiveKey } from './archive-migration'
// The original row is kept in memory to target an explicitly requested legacy deletion.
export interface ShelfItem {
  record: SavedDrink
  revision?: string
  legacyRow?: unknown
}

function legacy(value: unknown, index: number): ShelfItem | null {
  if (
    !object(value) ||
    typeof value.key !== 'string' ||
    !Object.hasOwn(menu, value.key) ||
    typeof value.story !== 'string' ||
    typeof value.alcohol !== 'boolean' ||
    (value.chord !== undefined && (!validLevels(value.chord) || !value.chord.some(level => level > 0))) ||
    (value.amounts !== undefined && !Array.isArray(value.amounts))
  )
    return null
  try {
    const entry: Entry = {
      key: value.key as Entry['key'],
      alcohol: value.alcohol,
      story: value.story,
    }
    if (Array.isArray(value.chord)) entry.chord = value.chord
    const recommended = buildDrinkSpec(entry, 'recommended')
    entry.amounts = Array.isArray(value.amounts)
      ? value.amounts
      : recommended.ingredients.map((p) => p.amount)
    const drink = buildDrinkSpec(entry, 'final')
    return {
      record: {
        id: 'legacy-' + index,
        createdAt: '',
        story: entry.story,
        drink,
      },
      legacyRow: value,
    }
  } catch {
    return null
  }
}

export function createArchive(storage: () => Storage = currentStorage) {
  const volatile = new Map<string|null,Map<string,SavedDrink>>()
  function temporary() {
    const owner = currentMember()
    let entries = volatile.get(owner)
    if (!entries) {entries = new Map(); volatile.set(owner,entries)}
    return entries
  }
  const owners = new WeakMap<ShelfItem, string | null>()
  if (typeof window !== 'undefined') {
    window.addEventListener('connected-clear-local', event => volatile.delete((event as CustomEvent<string|null>).detail))
  }
  function checkOwner(item: ShelfItem) {
    if (owners.has(item) && owners.get(item) !== currentMember()) throw Error('会员身份已更改，请重新打开酒单。')
  }

  function rows(key: string): unknown[] {
    const raw = storage().getItem(key)
    if (raw === null) return []
    const list: unknown = JSON.parse(raw)
    if (!Array.isArray(list)) throw new Error('收藏数据格式无法读取')
    return list
  }

  // Each new receipt owns one key. A successful click is durable before navigation,
  // and saving another glass in a second tab cannot replace this glass.
  function list() {
    const items: ShelfItem[] = Array.from(temporary().values(), (record) => ({
      record,
    }))
    let incomplete = false
    try {
      const db = storage()
      for (let i = 0; i < db.length; i++) {
        const key = db.key(i)
        if (!key?.startsWith(archiveKey + ':')) continue
        try {
          const revision = db.getItem(key) ?? 'null'
          const row: unknown = JSON.parse(revision)
          if (!savedDrink(row) || key !== archiveKey + ':' + row.id) {
            incomplete = true
            continue
          }
          if (!temporary().has(row.id)) items.push({ record: row, revision })
        } catch {
          incomplete = true
        }
      }
    } catch {
      incomplete = true
    }
    items.sort((a, b) => b.record.createdAt.localeCompare(a.record.createdAt))
    try {
      rows(legacyKey).forEach((value, i) => {
        const item = legacy(value, i)
        if (item) items.push(item)
        else incomplete = true
      })
    } catch {
      incomplete = true
    }
    items.forEach(item => owners.set(item, currentMember()))
    return { items, incomplete }
  }

  function writeLock<T>(operation: () => T): Promise<T> {
    if (!globalThis.navigator?.locks) return Promise.reject(Error('此浏览器无法锁定本地收藏。请在支持 Web Locks 的本地浏览器打开。'))
    const owner = currentMember()
    return navigator.locks.request('red-strings-private-archive-write', () => {
      if (currentMember() !== owner) throw Error('会员身份已更改。')
      return operation()
    })
  }

  function save(id: string, drink: AnyDrinkSpec, story?: string) {
    const row = toArchiveRow({ id, createdAt: new Date().toISOString(), drink, story }, true)
    if (!savedDrink(row)) throw Error('这张酒单无法保存。')
    try {
      // UI-issued UUIDs have one writer. Commit before the click returns so an
      // immediate navigation cannot cancel a pending lock request.
      const db = storage()
      const key = archiveKey + ':' + id
      if (db.getItem(key) !== null) throw Error('收藏编号已存在。')
      db.setItem(key, JSON.stringify(row))
      temporary().delete(id)
      return true
    } catch (err) {
      if (err instanceof Error && err.message === '收藏编号已存在。') throw err
      temporary().set(id, row)
      return false
    }
  }

  async function edit(item: ShelfItem, update: Partial<Annotation>, keepStory = true) {
    checkOwner(item)
    if (item.legacyRow !== undefined) throw Error('原始调弦记录只供查阅。')
    if (!item.record.archiveVersion) throw Error('请先在「备份与导入」中备份并升级旧收藏，再整理手记。')
    const annotation = { ...(item.record.annotation ?? blankAnnotation()), ...update }
    if (!validAnnotation(annotation)) throw Error('题记限 300 字，标签最多 12 个，每个限 40 字。')
    const row = { ...toArchiveRow(item.record, keepStory), annotation }
    if (temporary().get(row.id) === item.record) { temporary().set(row.id, row); return }
    await writeLock(() => {
      const db = storage(), key = archiveKey + ':' + row.id
      if (db.getItem(key) !== item.revision) throw Error('酒单已在其他标签页更改，请重新打开。')
      if (!keepStory) {
        forgetMigrationCopy(db, key)
        forgetBackup(db,row.id)
      }
      db.setItem(key, JSON.stringify(row))
    })
  }

  async function eraseStory(item: ShelfItem) {
    checkOwner(item)
    if (temporary().get(item.record.id) === item.record) {
      const row = {...item.record}
      delete row.story
      temporary().set(row.id,row)
      return
    }
    await writeLock(() => {
      const db = storage()
      if (item.legacyRow !== undefined) {
        const legacyItems = rows(legacyKey)
        const index = legacyItems.findIndex(row => JSON.stringify(row) === JSON.stringify(item.legacyRow))
        const original = legacyItems[index]
        if (!object(original)) throw Error('原记录已变更，请刷新。')
        legacyItems[index] = {...original,story:''}
        db.setItem(legacyKey,JSON.stringify(legacyItems))
      } else {
        const key = archiveKey + ':' + item.record.id
        if (db.getItem(key) !== item.revision) throw Error('酒单已更改，请重新打开。')
        const row = {...item.record}
        delete row.story
        forgetMigrationCopy(db,key)
        forgetBackup(db,row.id)
        db.setItem(key,JSON.stringify(row))
      }
    })
  }

  async function remove(item: ShelfItem) {
    checkOwner(item)
    if (temporary().get(item.record.id) === item.record) { temporary().delete(item.record.id); return }
    await writeLock(() => {
      const db = storage()
      if (item.legacyRow !== undefined) {
        const prior = rows(legacyKey)
        const i = prior.findIndex(row => JSON.stringify(row) === JSON.stringify(item.legacyRow))
        if (i < 0) throw Error('原记录已变更，请刷新。')
        prior.splice(i, 1)
        db.setItem(legacyKey, JSON.stringify(prior))
      } else {
        const key = archiveKey + ':' + item.record.id
        if (db.getItem(key) !== item.revision) throw Error('酒单已在其他标签页更改，请重新确认。')
        forgetMigrationCopy(db, key)
        forgetBackup(db,item.record.id,true)
        db.removeItem(key)
      }
    })
  }

  async function importRows(incoming: SavedDrink[], includeStory: boolean) {
    if (!incoming.every(savedDrink)) throw Error('备份中的酒单无法验证。')
    return writeLock(() => {
      const db = storage(), added: string[] = []
      try {
        for (const row of incoming) {
          const key = archiveKey + ':' + row.id
          if (db.getItem(key) !== null || temporary().has(row.id)) continue
          db.setItem(key, JSON.stringify(toArchiveRow(row, includeStory)))
          added.push(key)
        }
      } catch (err) {
        for (const key of added) db.removeItem(key)
        throw err
      }
      return added.length
    })
  }
  return { list, save, remove, edit, eraseStory, importRows, migration: archiveMigration(storage, writeLock, value => legacy(value, 0) !== null) }
}
export type ArchiveRepository = ReturnType<typeof createArchive>
