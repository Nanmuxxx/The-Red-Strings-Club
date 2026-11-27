import { archiveVersion, record, savedDrink, toArchiveRow } from './archive-format'

export const archiveKey = 'red-strings-archive-v2'
export const legacyKey = 'red-strings-recipes-v1'
export const journalKey = 'red-strings-private:migration:3'
const prefix = archiveKey + ':'
export interface MigrationPlan {
  version: 3
  rows: { key: string; raw: string }[]
  quarantine: { key: string; raw: string; position?: number }[]
}
function upgraded(raw: string, key: string): string | undefined {
  const row: unknown = JSON.parse(raw)
  if (!savedDrink(row) || prefix + row.id !== key) throw Error('无法验证存档。')
  if (row.archiveVersion === archiveVersion) return undefined
  return JSON.stringify(toArchiveRow(row, true))
}
function plan(db: Storage, readableInput: (value: unknown) => boolean): MigrationPlan {
  const result: MigrationPlan = { version: archiveVersion, rows: [], quarantine: [] }
  const keys = Array.from({ length: db.length }, (_, i) => db.key(i)).filter((k): k is string => k !== null).sort()
  for (const key of keys) {
    if (!key.startsWith(prefix) && key !== legacyKey) continue
    const raw = db.getItem(key)
    if (raw === null) continue
    try {
      if (key === legacyKey) {
        // V0.1 stored input rather than a signed recipe; leave these keys byte-for-byte intact.
        const rows: unknown = JSON.parse(raw)
        if (!Array.isArray(rows)) throw Error()
        rows.forEach((row, position) => {
          if (!readableInput(row)) result.quarantine.push({ key, position, raw: JSON.stringify(row) })
        })
      } else if (upgraded(raw, key) !== undefined) result.rows.push({ key, raw })
    } catch { result.quarantine.push({ key, raw }) }
  }
  return result
}
function journal(db: Storage): MigrationPlan | null {
  const raw = db.getItem(journalKey)
  if (raw === null) return null
  const doc: unknown = JSON.parse(raw)
  if (!record(doc) || doc.version !== archiveVersion || !Array.isArray(doc.rows) || !Array.isArray(doc.quarantine)) throw Error('迁移备份无法验证，原文件已保留。')
  const safe = (x: unknown) => record(x) && typeof x.key === 'string' && x.key.startsWith(prefix) && typeof x.raw === 'string'
  if (!doc.rows.every(row => safe(row) && upgraded(row.raw, row.key) !== undefined) ||
      !doc.quarantine.every(row => safe(row) || record(row) && row.key === legacyKey && typeof row.raw === 'string')) throw Error('迁移备份无法验证。')
  return {version: archiveVersion, rows: doc.rows, quarantine: doc.quarantine}
}
/** Called under the same write lock as an explicit deletion or story withdrawal. */
export function forgetMigrationCopy(db: Storage, key: string) {
  const snapshot = journal(db)
  if (!snapshot || !snapshot.rows.some(row => row.key === key)) return
  snapshot.rows = snapshot.rows.filter(row => row.key !== key)
  if (!snapshot.rows.length && !snapshot.quarantine.length) db.removeItem(journalKey)
  else db.setItem(journalKey, JSON.stringify(snapshot))
}

export function archiveMigration(storage: () => Storage, lock: <T>(operation: () => T) => Promise<T>,
  readableInput: (value: unknown) => boolean) {
  function preview() { return plan(storage(), readableInput) }
  function backup() { return journal(storage()) }
  function migrate(previewed: MigrationPlan) {
    return lock(() => {
      const db = storage(), existing = journal(db)
      const current = plan(db, readableInput)
      if (existing) {
        if (JSON.stringify(previewed) !== JSON.stringify(existing)) {
          // A successful double submission is idempotent. Future legacy rows need a fresh preview.
          if (!current.rows.length) return 0
          throw Error('请先处理现有迁移备份，然后重新预览。')
        }
      } else {
        if (JSON.stringify(current) !== JSON.stringify(previewed)) throw Error('其他标签页已修改收藏。请重新预览。')
        if (!current.rows.length && !current.quarantine.length) return 0
        // Storage.setItem is atomic. No primary key is touched until all originals are backed up.
        db.setItem(journalKey, JSON.stringify(current))
      }
      const source = existing ?? current
      let changes = 0
      for (const row of source.rows) {
        const after = upgraded(row.raw, row.key)!
        const now = db.getItem(row.key)
        if (now === after) continue
        if (now !== row.raw) throw Error('存档已在其他标签页变更，已保留备份。')
        db.setItem(row.key, after)
        changes++
      }
      return changes
    })
  }
  function restore(expected: MigrationPlan) {
    return lock(() => {
      const db = storage(), snapshot = journal(db)
      if (!snapshot || JSON.stringify(snapshot) !== JSON.stringify(expected)) throw Error('迁移备份已经变更。')
      let restored = 0, retained = 0
      for (const row of snapshot.rows) {
        const now = db.getItem(row.key)
        if (now === row.raw) continue
        // Keep post-migration edits and deletions. Never recreate an intentionally deleted story.
        if (now !== upgraded(row.raw, row.key)) { retained++; continue }
        db.setItem(row.key, row.raw)
        restored++
      }
      if (!retained) db.removeItem(journalKey)
      return { restored, retained }
    })
  }
  function discard(expected: MigrationPlan) {
    return lock(() => {
      const db = storage()
      if (JSON.stringify(journal(db)) !== JSON.stringify(expected)) throw Error('迁移备份已经变更。')
      db.removeItem(journalKey)
    })
  }
  return { preview, backup, migrate, restore, discard }
}
