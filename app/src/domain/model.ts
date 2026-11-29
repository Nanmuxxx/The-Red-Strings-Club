import type { AdaptiveEmotionProfile } from './adaptive'

/** Stable order of the six knobs in v0.1 and wire version 1.0. */
export const ordering = ['spark', 'rain', 'warm', 'bright', 'quiet', 'fresh'] as const
export type EmotionString = typeof ordering[number]
export type Category = 'zero-proof' | 'cocktail'
export type RecipeStage = 'recommended' | 'actual' | 'final'

/** Device-local transient inputs. The archived v0.1 data uses these names. */
export interface Entry {
  key: EmotionString
  story: string
  alcohol: boolean
  adaptive?: AdaptiveEmotionProfile
  chord?: number[]
  amounts?: number[]
}
export interface StoryContext { text: string }
export interface EmotionProfile {
  source: 'suggested' | 'confirmed'
  levels: number[]
  lead: EmotionString
}
export interface FlavorProfile {
  /** House style for the base, not sensory measurements of a finished glass. */
  notes: string[]
  accent: string | null
  accentShare: number
}
export interface Ingredient {
  id: string
  name: string
  carbonated: boolean
}
export type Portion = [name: string, ml: number]
export interface BaseRecipe {
  name: string
  feeling: string
  flavor: string
  english: string
  color: string
  garnish: string
  reason: string
  base: [string, string]
  extras: [Portion, Portion]
  swap: string
}
export interface DrinkSpec {
  schemaVersion: '1.0'
  /** Identifies this formula, including stage, tuning, category and quantities. */
  id: string
  baseRecipeId: EmotionString
  stage: RecipeStage
  name: string
  storySummary: string
  confirmedEmotion: EmotionProfile & { source: 'confirmed' }
  targetFlavor: FlavorProfile
  category: Category
  ingredients: { ingredientId: string; name: string; amount: number; unit: 'mL' }[]
  totalVolumeMl: number
  steps: string[]
  alternatives: string[]
  allergenNotes: string[]
  validation: { status: 'valid' | 'incomplete'; issues: string[] }
}
export interface MixingSession {
  entry: Entry
  items: Portion[]
  amounts: number[]
}
export interface BartenderResponse {
  provider: string
  kind: 'local-rules' | 'model'
  line: string
  emotion: EmotionProfile & { source: 'suggested' }
}
export interface UserPreference { preferredCategory: Category; musicEnabled: boolean }
export interface ArchiveEntry { id: string; createdAt: string; drink: DrinkSpec }
