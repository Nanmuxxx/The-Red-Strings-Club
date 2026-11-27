import { readDrinkSpec, type AnyDrinkSpec } from '../../domain/mixology/spec'
import {
  buildDrinkSpec,
  menu,
  type Entry,
} from '../../engines'

export const archiveKey = 'red-strings-archive-v2'
const legacyKey = 'red-strings-recipes-v1'
export interface SavedDrink {
  id:string
  createdAt:string
  drink:AnyDrinkSpec
  story?: string
}
// The original row is kept in memory to target an explicitly requested legacy deletion.
export interface ShelfItem {
  record: SavedDrink
  legacyRow?: unknown
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
function savedDrink(value: unknown): value is SavedDrink {
  return (
    object(value) &&
    typeof value.id === 'string' &&
    typeof value.createdAt === 'string' &&
    (value.story === undefined || typeof value.story === 'string') &&
    readDrinkSpec(value.drink) &&
    value.drink.stage === 'final'
  )
}
function legacy(value: unknown, index: number): ShelfItem | null {
  if (
    !object(value) ||
    typeof value.key !== 'string' ||
    !Object.hasOwn(menu, value.key) ||
    typeof value.story !== 'string' ||
    typeof value.alcohol !== 'boolean'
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

export function createArchive(storage: () => Storage = () => localStorage) {
  const temporary = new Map<string, SavedDrink>()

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
    const items: ShelfItem[] = Array.from(temporary.values(), (record) => ({
      record,
    }))
    let incomplete = false
    try {
      const db = storage()
      for (let i = 0; i < db.length; i++) {
        const key = db.key(i)
        if (!key?.startsWith(archiveKey + ':')) continue
        try {
          const row: unknown = JSON.parse(db.getItem(key) ?? 'null')
          if (!savedDrink(row) || key !== archiveKey + ':' + row.id) {
            incomplete = true
            continue
          }
          if (!temporary.has(row.id)) items.push({ record: row })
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
    return { items, incomplete }
  }

  function save(id: string, drink: AnyDrinkSpec, story?: string) {
    if (drink.stage !== 'final' || !readDrinkSpec(drink))
      throw new Error('这张酒单无法保存')
    const record: SavedDrink = {
      id,
      createdAt: new Date().toISOString(),
      drink,
      ...(story ? { story } : {}),
    }
    try {
      storage().setItem(archiveKey + ':' + id, JSON.stringify(record))
      temporary.delete(id)
      return true
    } catch {
      temporary.set(id, record)
      return false
    }
  }

  async function remove(item: ShelfItem) {
    if (item.legacyRow === undefined) {
      if (!temporary.has(item.record.id))
        storage().removeItem(archiveKey + ':' + item.record.id)
      temporary.delete(item.record.id)
      return
    }
    function removeLegacy() {
      const prior = rows(legacyKey)
      const target = JSON.stringify(item.legacyRow)
      const i = prior.findIndex((row) => JSON.stringify(row) === target)
      if (i < 0) return
      prior.splice(i, 1)
      storage().setItem(legacyKey, JSON.stringify(prior))
    }
    if (typeof navigator !== 'undefined' && navigator.locks)
      await navigator.locks.request(legacyKey, removeLegacy)
    else removeLegacy()
  }
  return { list, save, remove }
}
