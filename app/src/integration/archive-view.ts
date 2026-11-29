import { readDrinkSpec } from '../domain/mixology/spec'
import type { Category } from '../domain/model'

export interface ArchiveView {
  readonly protocol: 'rsc.lab.archive-view/1'
  readonly id: string
  readonly createdAt: string
  readonly schemaVersion: '1.0' | '2.0' | '3.0'
  readonly category: Category
  readonly name: string
  readonly ingredients: readonly Readonly<{ ingredientId: string; name: string; amount: number; unit: 'mL' }>[]
  readonly totalVolumeMl: number
  readonly steps: readonly string[]
  readonly allergenNotes: readonly string[]
  readonly story?: string
}

export type ArchiveViewResult = { ok: true; view: ArchiveView } | { ok: false; reason: 'unsupported-version' | 'invalid-record' }

/** Reads an existing private SavedDrink JSON row; never opens storage or writes
 * a migration. Explicit field projection omits unknown extension fields. */
export function readArchiveView(value: unknown, options: { includeStory?: boolean } = {}): ArchiveViewResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, reason: 'invalid-record' }
  const row = value as Record<string, unknown>
  const drink = row.drink
  if (!drink || typeof drink !== 'object' || !('schemaVersion' in drink)) return { ok: false, reason: 'invalid-record' }
  if (drink.schemaVersion !== '1.0' && drink.schemaVersion !== '2.0' && drink.schemaVersion !== '3.0') return { ok: false, reason: 'unsupported-version' }
  if (typeof row.id !== 'string' || !row.id || typeof row.createdAt !== 'string' ||
      (row.story !== undefined && typeof row.story !== 'string') || !readDrinkSpec(drink) || drink.stage !== 'final') {
    return { ok: false, reason: 'invalid-record' }
  }
  const ingredients = drink.ingredients.map(({ ingredientId, name, amount, unit }) =>
    Object.freeze({ ingredientId, name, amount, unit }))
  return {
    ok: true, view: Object.freeze({
      protocol: 'rsc.lab.archive-view/1', id: row.id, createdAt: row.createdAt, category: drink.category,
      schemaVersion: drink.schemaVersion, name: drink.name, ingredients: Object.freeze(ingredients),
      totalVolumeMl: drink.totalVolumeMl, steps: Object.freeze([...drink.steps]), allergenNotes: Object.freeze([...drink.allergenNotes]),
      ...(options.includeStory === true && typeof row.story === 'string' ? { story: row.story } : {}),
    }),
  }
}
