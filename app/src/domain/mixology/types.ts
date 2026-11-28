import type { Category } from '../model'

export const axes = ['acidity', 'sweetness', 'bitterness', 'spice', 'freshness', 'body'] as const
export type Axis = typeof axes[number]
export type FlavorVector = Record<Axis, number> // internal sensory estimates, 0..1
export type TastePreferences = Partial<Record<Axis, number>> // -1..1, absent = neutral
export interface IngredientConstraints {
  available?: string[] // omitted = open pantry, [] = explicitly empty
  excluded: string[]
  allergens: string[]
  tools?: string[] // omitted = all, [] = none
  adultConfirmed: boolean
}
export interface IngredientData {
  id: string
  nameZh: string
  nameEn: string
  category: string
  flavorProfile: FlavorVector
  role: 'base' | 'mixer' | 'accent' | 'sweetener' | 'spirit'
  substitutions: string[]
  unit: 'mL'
  allergens: string[]
  allergenStatus: 'label-required' | 'single-ingredient'
  dietaryTags: string[]
  alcoholic: boolean
  carbonated: boolean
  preparation: string
  sources: string[]
}
export interface RecipeSlot {
  ingredientId: string
  ml: number
  minMl: number
  maxMl: number
  substitutes: string[] // explicit compatible options for this slot
}
export interface RecipeTemplate {
  id: string
  version: string
  name: string
  category: Category
  slots: RecipeSlot[]
  tools: string[]
  method: string
  sources: string[]
}
export interface MixLine {
  slotId: string // original template ingredient
  ingredientId: string
  ml: number
}
export interface Assessment {
  withinRecipeLimits: boolean
  valid: boolean
  issues: string[]
  warnings: string[]
  totalMl: number
  estimated: FlavorVector
  steps: string[]
}
export interface Candidate {
  recipe: RecipeTemplate
  lines: MixLine[]
  target: FlavorVector
  score: number // lower is better
  explanation: string[]
}
export interface SearchResult {
  candidates: Candidate[] // sorted best first, empty = no solution
  issues: string[]
}
