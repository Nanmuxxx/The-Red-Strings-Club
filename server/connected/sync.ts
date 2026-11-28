import { canonical, validCloudValue } from '../../app/src/connected/projection'
import { query, type Database, type Row } from './db'
export interface Device {
  owner: string
  device: string
}
export const activeDevice =
  'EXISTS(SELECT 1 FROM devices WHERE owner=? AND id=? AND expires>?)'
export function change(row: Row) {
  return {
    kind: row.kind,
    id: row.id,
    version: row.version,
    cursor: row.seq,
    value: row.value === null ? null : JSON.parse(String(row.value)),
  }
}
function object(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
export async function push(db: Database, session: Device, candidate: unknown) {
  const opId =
    object(candidate) && typeof candidate.opId === 'string'
      ? candidate.opId
      : ''
  const invalid = { opId, status: 'invalid', version: 0 }
  if (
    !object(candidate) ||
    Object.keys(candidate).some(
      (k) => !['opId', 'kind', 'id', 'value', 'baseVersion'].includes(k),
    )
  )
    return invalid
  const { kind, id, baseVersion, value } = candidate
  if (
    !/^[A-Za-z0-9_-]{1,100}$/.test(opId) ||
    typeof id !== 'string' ||
    id.length < 1 ||
    id.length > 200 ||
    (kind !== 'archive' && kind !== 'pantry') ||
    (kind === 'pantry' && id !== 'profile') ||
    typeof baseVersion !== 'number' ||
    !Number.isSafeInteger(baseVersion) ||
    baseVersion < 0 ||
    (value !== null && !validCloudValue(kind, id, value))
  )
    return invalid
  const raw = value === null ? null : JSON.stringify(value)
  if (raw && new TextEncoder().encode(raw).length > 65536) return invalid
  const digest = Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(canonical([kind, id, baseVersion, value])),
      ),
    ),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('')
  const { owner, device } = session
  const [, , receipt, current] = await db.batch([
    query(
      db,
      `INSERT OR IGNORE INTO operations(owner,op,digest,version)
      SELECT ?,?,?,? WHERE COALESCE((SELECT version FROM entries WHERE owner=? AND kind=? AND id=?),0)=?
      AND ${activeDevice}
      AND ((SELECT COUNT(*) FROM operations WHERE owner=?)<50000 OR
           (?=1 AND EXISTS(SELECT 1 FROM entries WHERE owner=? AND kind=? AND id=? AND value IS NOT NULL)))
      AND (? > 0 OR (SELECT COUNT(*) FROM entries WHERE owner=?)<2000)`,
      owner,
      opId,
      digest,
      baseVersion + 1,
      owner,
      kind,
      id,
      baseVersion,
      owner,
      device,
      Date.now(),
      owner,
      value === null ? 1 : 0,
      owner,
      kind,
      id,
      baseVersion,
      owner,
    ),
    query(
      db,
      `INSERT INTO entries(owner,kind,id,seq,version,value)
      SELECT owner,?,?,seq,version,? FROM operations WHERE owner=? AND op=? AND digest=?
      ON CONFLICT(owner,kind,id) DO UPDATE SET seq=excluded.seq,version=excluded.version,value=excluded.value
      WHERE entries.seq<excluded.seq`,
      kind,
      id,
      raw,
      owner,
      opId,
      digest,
    ),
    query(
      db,
      'SELECT version,digest FROM operations WHERE owner=? AND op=?',
      owner,
      opId,
    ),
    query(
      db,
      'SELECT kind,id,seq,version,value FROM entries WHERE owner=? AND kind=? AND id=?',
      owner,
      kind,
      id,
    ),
  ])
  const accepted = receipt.results[0],
    latest = current.results[0]
  if (accepted)
    return accepted.digest === digest
      ? { opId, status: 'applied', version: accepted.version }
      : invalid
  if ((latest?.version ?? 0) === baseVersion)
    return { ...invalid, reason: 'unavailable' }
  return {
    opId,
    status: 'conflict',
    version: latest?.version ?? 0,
    ...(latest ? { change: change(latest) } : {}),
  }
}
