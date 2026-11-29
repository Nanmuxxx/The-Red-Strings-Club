import { parseProfile } from '../features/private-pantry/profile'
import { savedDrink, type SavedDrink } from '../services/storage/archive-format'
import { type Records } from './records'

export const backupKey = 'red-strings-connected-merge-backup-1'
export function snapshot(local:Records) {
  return JSON.stringify({format:'red-strings.connected-backup',version:1,archives:Object.values(local).filter(v=>'drink' in v),
    pantry:local['pantry:profile'] ?? null},null,2)
}
export function readBackup(raw:string):Records {
  const p = JSON.parse(raw)
  if (p.format !== 'red-strings.connected-backup' || p.version !== 1 || !Array.isArray(p.archives) ||
      !p.archives.every(savedDrink) || new Set(p.archives.map((r:SavedDrink) => r.id)).size !== p.archives.length) {
    throw Error('合并备份无法验证。')
  }
  const rows:Records = {}
  for (const row of p.archives) rows['archive:'+row.id] = row
  if (p.pantry !== null) rows['pantry:profile'] = parseProfile(JSON.stringify(p.pantry))
  return rows
}
/** Explicit local erasure also withdraws the relevant copy from pre-merge recovery. */
export function forgetBackup(db:Storage,id?:string,wholeRow = false) {
  const raw = db.getItem(backupKey)
  if (!raw) return
  const rows = readBackup(raw)
  for (const [key,row] of Object.entries(rows)) {
    if (!('drink' in row) || id !== undefined && id !== row.id) continue
    if (wholeRow) delete rows[key]
    else delete row.story
  }
  db.setItem(backupKey,snapshot(rows))
}
