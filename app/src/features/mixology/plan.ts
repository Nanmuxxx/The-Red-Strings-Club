import type { Candidate, IngredientConstraints, TastePreferences } from '../../domain/mixology/types'
import { ingredients } from '../../domain/mixology/library'

export interface PantrySettings {
  preferences: TastePreferences
  constraints: IngredientConstraints
}
export type BenchPlan = { mode: 'legacy' } | (PantrySettings & { mode: 'advanced'; candidate: Candidate })

export const ingredientNames = new Map(ingredients.map(item => [item.id, item.nameZh]))
export const ingredientName = (id: string) => ingredientNames.get(id) ?? id
export const freshPantry = (): PantrySettings => ({
  preferences: {},
  constraints: { excluded: [], allergens: [], adultConfirmed: false },
})
export function hasSettings({ preferences, constraints }: PantrySettings) {
  return Object.keys(preferences).length > 0 || constraints.available !== undefined ||
    constraints.tools !== undefined || constraints.excluded.length > 0 || constraints.allergens.length > 0
}
