import { ingredientFor } from '../domain/catalog'
import { recipeData } from './recipe'
import { ordering, type DrinkSpec } from '../domain/model'
import { chordInfo, validLevels } from './emotion'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function strings(value: unknown): value is string[] {
  return Array.isArray(value) && Array.from(value).every(s => typeof s === 'string')
}
function knownKey(value: unknown): value is typeof ordering[number] {
  return ordering.some(key => key === value)
}

/** Checks stored snapshots at the JSON boundary without rewriting their original instructions. */
export function validateDrinkSpec(value: unknown): value is DrinkSpec {
  if (!record(value) || value.schemaVersion !== '1.0' || !knownKey(value.baseRecipeId)) return false
  if (typeof value.id !== 'string' || !value.id || typeof value.name !== 'string' || !value.name
    || typeof value.storySummary !== 'string') return false
  if (value.stage !== 'recommended' && value.stage !== 'actual' && value.stage !== 'final') return false
  if (value.category !== 'zero-proof' && value.category !== 'cocktail') return false
  const emotion = value.confirmedEmotion
  if (!record(emotion) || emotion.source !== 'confirmed' || emotion.lead !== value.baseRecipeId
    || !validLevels(emotion.levels) || chordInfo({ key: value.baseRecipeId, chord: emotion.levels })?.main !== emotion.lead) return false
  const flavor = value.targetFlavor
  if (!record(flavor) || !strings(flavor.notes) || (flavor.accent !== null && typeof flavor.accent !== 'string')
    || typeof flavor.accentShare !== 'number' || !Number.isFinite(flavor.accentShare)
    || flavor.accentShare < 0 || flavor.accentShare > 1) return false
  if (!Array.isArray(value.ingredients) || !value.ingredients.length) return false
  const formula = recipeData({
    key: value.baseRecipeId, chord: emotion.levels, story: '', alcohol: value.category === 'cocktail',
  }).ingredients
  if (formula.length !== value.ingredients.length) return false
  let sum = 0
  let missing = false
  for (const [index, part] of value.ingredients.entries()) {
    const [name, suggested] = formula[index]
    if (!record(part) || part.ingredientId !== ingredientFor(name).id || part.name !== name
      || part.unit !== 'mL' || typeof part.amount !== 'number' || !Number.isInteger(part.amount)
      || part.amount < 0 || part.amount > Math.min(200, Math.round(suggested * 1.5))
      || (value.stage === 'recommended' && part.amount !== suggested)) return false
    sum += part.amount
    missing ||= part.amount === 0
  }
  if (missing && value.stage !== 'actual') return false
  const validation = value.validation
  return sum === value.totalVolumeMl && sum <= 300
    && strings(value.steps) && value.steps.length > 0
    && strings(value.alternatives) && strings(value.allergenNotes)
    && record(validation) && validation.status === (missing ? 'incomplete' : 'valid')
    && strings(validation.issues) && (validation.issues.length > 0) === missing
}
