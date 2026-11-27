import { ingredients, toolLabels } from '../domain/mixology/library'
import { axes, type IngredientConstraints, type TastePreferences } from '../domain/mixology/types'

export interface PrivatePantryDTO {
  protocol: 'rsc.lab.private-pantry/1'
  available?: string[]
  excluded: string[]
  allergens: string[]
  tools?: string[]
  tastePreferences: TastePreferences
}
export type PantryReadResult =
  | { ok: true; constraints: IngredientConstraints; tastePreferences: TastePreferences }
  | { ok: false; reason: 'unsupported-version' | 'invalid-fields' | 'unknown-id' }

const ingredientIds = new Set(ingredients.map(item => item.id))
const allergens = new Set(ingredients.flatMap(item => item.allergens))
const tools = new Set(Object.keys(toolLabels))
const keys = new Set(['protocol', 'available', 'excluded', 'allergens', 'tools', 'tastePreferences'])
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const isList = (x: unknown): x is string[] => Array.isArray(x) && x.length <= 100 &&
  Array.from(x).every(v => typeof v === 'string' && v.length > 0 && v.length <= 80)

/** Accept JSON DTOs only. The separate boolean is owned by the transient age
 * gate; stored fields cannot supply it. A failure yields no usable constraints. */
export function readPrivatePantry(value: unknown, adultConfirmedThisSession = false): PantryReadResult {
  if (!isRecord(value)) return { ok: false, reason: 'invalid-fields' }
  if (value.protocol !== 'rsc.lab.private-pantry/1') return { ok: false, reason: 'unsupported-version' }
  if (!Object.keys(value).every(key => keys.has(key)) || !isList(value.excluded) || !isList(value.allergens) ||
      (value.available !== undefined && !isList(value.available)) || (value.tools !== undefined && !isList(value.tools)) ||
      !isRecord(value.tastePreferences)) return { ok: false, reason: 'invalid-fields' }
  if (!value.excluded.every(id => ingredientIds.has(id)) || !value.allergens.every(id => allergens.has(id)) ||
      (value.available !== undefined && !value.available.every(id => ingredientIds.has(id))) ||
      (value.tools !== undefined && !value.tools.every(id => tools.has(id)))) return { ok: false, reason: 'unknown-id' }
  const preferences: TastePreferences = {}
  for (const [key, amount] of Object.entries(value.tastePreferences)) {
    const axis = axes.find(axis => axis === key)
    if (!axis || typeof amount !== 'number' || !Number.isFinite(amount) || Math.abs(amount) > 1) {
      return { ok: false, reason: 'invalid-fields' }
    }
    preferences[axis] = amount
  }
  return {
    ok: true, tastePreferences: preferences, constraints: {
      excluded: [...new Set(value.excluded)], allergens: [...new Set(value.allergens)],
      ...(value.available !== undefined ? { available: [...new Set(value.available)] } : {}),
      ...(value.tools !== undefined ? { tools: [...new Set(value.tools)] } : {}),
      adultConfirmed: adultConfirmedThisSession === true,
    },
  }
}
