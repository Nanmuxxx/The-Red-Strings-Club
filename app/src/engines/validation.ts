import { formulaId } from '../domain/formula-id'
import { ingredientCatalog } from '../domain/catalog'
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
  const ingredients: DrinkSpec['ingredients'] = []
  const ids = new Set<string>()
  let sum = 0
  let missing = false
  // A saved snapshot must read back independently of the current recommendation and labels.
  for (const part of value.ingredients) {
    if (!record(part) || typeof part.ingredientId !== 'string' || ids.has(part.ingredientId)
      || !ingredientCatalog.some(item => item.id === part.ingredientId)
      || typeof part.name !== 'string' || !part.name
      || part.unit !== 'mL' || typeof part.amount !== 'number' || !Number.isInteger(part.amount)
      || part.amount < 0 || part.amount > 200) return false
    ingredients.push({ ingredientId: part.ingredientId, name: part.name, amount: part.amount, unit: 'mL' })
    ids.add(part.ingredientId)
    sum += part.amount
    missing ||= part.amount === 0
  }
  const spirit = ['white-rum', 'gin', 'whisky', 'vodka'].some(id => ids.has(id))
  if (spirit !== (value.category === 'cocktail')) return false
  const confirmedEmotion = { source: 'confirmed' as const, levels: emotion.levels, lead: value.baseRecipeId }
  if (value.id !== formulaId({
    baseRecipeId: value.baseRecipeId, category: value.category, stage: value.stage, confirmedEmotion, ingredients,
  })) return false
  if (missing && value.stage !== 'actual') return false
  const validation = value.validation
  return sum === value.totalVolumeMl && sum <= 300
    && strings(value.steps) && value.steps.length > 0
    && strings(value.alternatives) && strings(value.allergenNotes)
    && record(validation) && validation.status === (missing ? 'incomplete' : 'valid')
    && strings(validation.issues) && (validation.issues.length > 0) === missing
}
