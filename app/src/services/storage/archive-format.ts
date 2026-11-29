import { readDrinkSpec, type AnyDrinkSpec } from '../../domain/mixology/spec'
import { leadLabel } from '../../integration/drink-strings'
import { readArchiveView } from '../../integration/archive-view'

export const archiveFormat = 'red-strings.personal-archive'
export const archiveVersion = 3
export const maxArchiveBytes = 8 * 1024 * 1024
export interface Annotation {
  favorite: boolean
  tags: string[]
  inscription: string
}
export interface SavedDrink {
  id: string
  createdAt: string
  drink: AnyDrinkSpec
  story?: string
  archiveVersion?: 3
  annotation?: Annotation
}
export const blankAnnotation = (): Annotation => ({ favorite: false, tags: [], inscription: '' })
export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
export function validAnnotation(value: unknown): value is Annotation {
  return record(value) && typeof value.favorite === 'boolean' &&
    typeof value.inscription === 'string' && value.inscription.length <= 300 &&
    Array.isArray(value.tags) && value.tags.length <= 12 &&
    value.tags.every(tag => typeof tag === 'string' && tag.length > 0 && tag.length <= 40)
}
export function savedDrink(value: unknown): value is SavedDrink {
  return record(value) && typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 200 &&
    typeof value.createdAt === 'string' && (value.createdAt === '' || Number.isFinite(Date.parse(value.createdAt))) &&
    (value.story === undefined || typeof value.story === 'string' && value.story.length <= 8000) &&
    (value.archiveVersion === undefined && value.annotation === undefined ||
      value.archiveVersion === archiveVersion && validAnnotation(value.annotation)) &&
    readDrinkSpec(value.drink) && value.drink.stage === 'final'
}
export function toArchiveRow(row: SavedDrink, includeStory: boolean): SavedDrink {
  return { archiveVersion, id: row.id, createdAt: row.createdAt, drink: row.drink,
    annotation: row.annotation ?? blankAnnotation(), ...(includeStory && row.story ? { story: row.story } : {}) }
}
export function backupArchive(rows: SavedDrink[], includeStory: boolean) {
  return { format: archiveFormat, version: archiveVersion, archives: rows.map(row => toArchiveRow(row, includeStory)) }
}
export function parseBackup(raw: string): SavedDrink[] {
  if (new Blob([raw]).size > maxArchiveBytes) throw Error('文件超过 8 MiB。')
  const value: unknown = JSON.parse(raw)
  const rows = record(value) && value.format === archiveFormat && value.version === archiveVersion
    ? value.archives : savedDrink(value) ? [value] : null
  if (!Array.isArray(rows) || !rows.every(savedDrink)) throw Error('无法导入这份文件。请检查备份版本与配方。')
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw Error('备份中有重复的收藏编号。')
  return rows
}
/** Include only the final expression a guest chose to attach to a share card. */
function shareExpression(drink: AnyDrinkSpec) {
  if (drink.schemaVersion !== '3.0') {
    return {lead:drink.confirmedEmotion.lead, flavor:drink.schemaVersion === '1.0' ? drink.targetFlavor.notes : drink.estimatedFlavor}
  }
  return {
    lead:leadLabel(drink), schemaVersion:drink.schemaVersion, mappingVersion:drink.matrixVersion,
    strings:drink.confirmedEmotion.strings.map(({labelZh, labelEn, confirmedIntensity, flavorIntent}) =>
      ({labelZh, labelEn, confirmedIntensity, flavorIntent:[...flavorIntent]})),
    targetFlavor:{...drink.targetFlavor}, flavor:{...drink.estimatedFlavor},
  }
}

/** Share files intentionally omit full formula IDs, constraints, tags, notes and AI narrative. */
export function shareDrink(row: SavedDrink, mode: 'recipe' | 'card' | 'story') {
  const result = readArchiveView(row, { includeStory: mode === 'story' })
  if (!result.ok) throw Error('无法读取酒单。')
  const v = result.view
  return { name: v.name, category: v.category, ingredients: v.ingredients, totalVolumeMl: v.totalVolumeMl,
    steps: v.steps, allergenNotes: v.allergenNotes,
    ...(mode !== 'recipe' ? shareExpression(row.drink) : {}), ...(v.story ? { story: v.story } : {}) }
}
