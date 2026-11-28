import { voices } from '../catalog'
import { ordering, type Category, type DrinkSpec, type Entry } from '../model'
import { chordInfo, validLevels } from '../../engines/emotion'
import { validateDrinkSpec } from '../../engines/validation'
import { assess, targetFlavor, MATRIX_VERSION, axisNames } from '../../engines/advanced'
import {
  ingredients,
  recipes,
  toolLabels,
  INGREDIENT_DATABASE_VERSION,
  RECIPE_LIBRARY_VERSION,
} from './library'
import {
  axes,
  type Assessment,
  type Candidate,
  type FlavorVector,
  type IngredientConstraints,
  type MixLine,
  type TastePreferences,
} from './types'
import { parseNarrative, type Narrative } from '../../services/ai/narrative'

export interface AdvancedDrinkSpec {
  schemaVersion: '2.0'
  matrixVersion: string
  engineVersion: '2.0.0' | '2.1.0'
  ingredientDatabaseVersion: string
  recipeLibraryVersion: string
  id: string
  stage: 'final'
  category: Category
  baseRecipeId: string
  recipeVersion: string
  name: string
  storySummary: string
  confirmedEmotion: DrinkSpec['confirmedEmotion']
  targetFlavor: FlavorVector
  estimatedFlavor: FlavorVector
  tastePreferences: TastePreferences
  ingredientConstraints: IngredientConstraints
  recommendedRecipe: MixLine[]
  ingredients: (DrinkSpec['ingredients'][number] & { slotId: string })[] // actual, ordered by slot
  totalVolumeMl: number
  steps: string[]
  equipment: string[]
  alternatives: string[]
  allergenNotes: string[]
  validation: { status: 'valid'; issues: string[] }
  explanation: string[]
  provenance: string[]
  narrative?: Narrative
}
export type AnyDrinkSpec = DrinkSpec | AdvancedDrinkSpec

const flavorNames = axisNames
export function flavorNotes(profile: FlavorVector) {
  return [...axes]
    .sort((a, b) => profile[b] - profile[a])
    .slice(0, 2)
    .map((axis) => flavorNames[axis])
    .join(' · ')
}

function identity(
  s: Pick<
    AdvancedDrinkSpec,
    | 'baseRecipeId'
    | 'recipeVersion'
    | 'confirmedEmotion'
    | 'ingredients'
    | 'recommendedRecipe'
    | 'tastePreferences'
    | 'ingredientConstraints'
    | 'category'
  >,
) {
  // A canonical fingerprint of the inputs and the two distinct pours, independent of narration.
  return JSON.stringify([
    2,
    s.baseRecipeId,
    s.recipeVersion,
    s.category,
    s.confirmedEmotion.lead,
    s.confirmedEmotion.levels,
    axes.map((k) => s.tastePreferences[k] ?? 0),
    s.ingredientConstraints.available?.slice().sort() ?? null,
    s.ingredientConstraints.excluded.slice().sort(),
    s.ingredientConstraints.allergens.slice().sort(),
    s.ingredientConstraints.tools?.slice().sort() ?? null,
    s.ingredientConstraints.adultConfirmed,
    s.recommendedRecipe.map((l) => [l.slotId, l.ingredientId, l.ml]),
    s.ingredients.map((l) => [l.slotId, l.ingredientId, l.amount]),
  ])
}

export function buildAdvancedSpec(
  entry: Entry,
  preferences: TastePreferences,
  constraints: IngredientConstraints,
  candidate: Candidate,
  lines: MixLine[],
  preview: Assessment,
): AdvancedDrinkSpec {
  const actual = assess(candidate, lines, constraints, 'receipt')
  const recommendation = assess(candidate, candidate.lines, constraints)
  const recipe = recipes.find(
    (r) => r.id === candidate.recipe.id && r.version === candidate.recipe.version,
  )
  const mapped = targetFlavor(entry, preferences)
  const samePreview =
    preview.valid &&
    preview.totalMl === actual.totalMl &&
    axes.every((k) => preview.estimated[k] === actual.estimated[k])
  const levels = entry.chord?.slice() ?? ordering.map((key) => (key === entry.key ? 10 : 0))
  const lead = chordInfo({ key: entry.key, chord: levels })?.main
  if (
    !recipe ||
    !mapped ||
    !samePreview ||
    axes.some((k) => mapped.target[k] !== candidate.target[k]) ||
    !actual.valid ||
    !recommendation.valid ||
    !lead ||
    recipe.category !== (entry.alcohol ? 'cocktail' : 'zero-proof')
  )
    throw new RangeError('这杯尚未通过配方校验。')
  const measured = lines.map((line) => ({
    slotId: line.slotId,
    ingredientId: line.ingredientId,
    name: ingredients.find((i) => i.id === line.ingredientId)!.nameZh,
    amount: line.ml,
    unit: 'mL' as const,
  }))
  const spec: AdvancedDrinkSpec = {
    schemaVersion: '2.0',
    matrixVersion: MATRIX_VERSION,
    // Existing readers can still open every cup that fits the original recipe rules.
    engineVersion: actual.withinRecipeLimits ? '2.0.0' : '2.1.0',
    ingredientDatabaseVersion: INGREDIENT_DATABASE_VERSION,
    recipeLibraryVersion: RECIPE_LIBRARY_VERSION,
    stage: 'final',
    id: '',
    baseRecipeId: recipe.id,
    recipeVersion: recipe.version,
    category: recipe.category,
    name: recipe.name,
    storySummary: '这一杯想留下' + voices[lead].label + '。',
    confirmedEmotion: { source: 'confirmed', levels, lead },
    targetFlavor: { ...candidate.target },
    estimatedFlavor: actual.estimated,
    recommendedRecipe: candidate.lines.map((l) => ({ ...l })),
    ingredients: measured,
    totalVolumeMl: actual.totalMl,
    steps: actual.steps,
    tastePreferences: { ...preferences },
    ingredientConstraints: structuredClone(constraints),
    equipment: recipe.tools.map((id) => toolLabels[id]),
    validation: { status: 'valid', issues: [] },
    explanation: [...candidate.explanation],
    alternatives: [],
    allergenNotes: [...actual.warnings],
    provenance: [
      ...new Set([
        ...recipe.sources,
        ...lines.flatMap((l) => ingredients.find((i) => i.id === l.ingredientId)!.sources),
      ]),
    ],
  }
  for (const part of measured) {
    const preferred = candidate.lines.find((l) => l.slotId === part.slotId)!
    if (preferred.ingredientId !== part.ingredientId || preferred.ml !== part.amount) {
      const from = ingredients.find((i) => i.id === preferred.ingredientId)!
      spec.alternatives.push(
        '实倒' +
          part.name +
          ' ' +
          part.amount +
          ' mL，原建议' +
          from.nameZh +
          ' ' +
          preferred.ml +
          ' mL。',
      )
    }
  }
  spec.id = identity(spec)
  return spec
}

function record(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}
function strings(x: unknown): x is string[] {
  return Array.isArray(x) && x.length <= 200 && x.every((v) => typeof v === 'string' && v.length <= 2048)
}
function vector(x: unknown): x is FlavorVector {
  return (
    record(x) &&
    axes.every(
      (k) => typeof x[k] === 'number' && Number.isFinite(x[k]) && Number(x[k]) >= 0 && Number(x[k]) <= 1,
    )
  )
}
function line(x: unknown): x is MixLine {
  return (
    record(x) &&
    typeof x.slotId === 'string' &&
    typeof x.ingredientId === 'string' &&
    typeof x.ml === 'number' &&
    Number.isFinite(x.ml) &&
    x.ml > 0
  )
}
export function validateAdvancedSpec(x: unknown): x is AdvancedDrinkSpec {
  if (
    !record(x) ||
    x.schemaVersion !== '2.0' ||
    x.matrixVersion !== MATRIX_VERSION ||
    (x.engineVersion !== '2.0.0' && x.engineVersion !== '2.1.0') ||
    x.stage !== 'final' ||
    x.ingredientDatabaseVersion !== INGREDIENT_DATABASE_VERSION ||
    x.recipeLibraryVersion !== RECIPE_LIBRARY_VERSION ||
    typeof x.name !== 'string' ||
    !x.name.trim() ||
    x.name.length > 120 ||
    typeof x.storySummary !== 'string' ||
    !vector(x.targetFlavor) ||
    !vector(x.estimatedFlavor) ||
    !record(x.tastePreferences) ||
    !Object.entries(x.tastePreferences).every(
      ([k, v]) =>
        axes.some((a) => a === k) && typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1,
    )
  )
    return false
  const recipe = recipes.find(
    (r) => r.id === x.baseRecipeId && r.version === x.recipeVersion && r.category === x.category,
  )
  const e = x.confirmedEmotion,
    c = x.ingredientConstraints
  if (
    !recipe ||
    !record(e) ||
    e.source !== 'confirmed' ||
    !validLevels(e.levels) ||
    !ordering.some((k) => k === e.lead) ||
    chordInfo({ key: e.lead as Entry['key'], chord: e.levels })?.main !== e.lead ||
    !record(c) ||
    typeof c.adultConfirmed !== 'boolean' ||
    !strings(c.allergens) ||
    !strings(c.excluded) ||
    (c.tools !== undefined && !strings(c.tools)) ||
    (c.available !== undefined && !strings(c.available))
  )
    return false
  if (
    !Array.isArray(x.recommendedRecipe) ||
    x.recommendedRecipe.length !== recipe.slots.length ||
    !x.recommendedRecipe.every(line) ||
    !Array.isArray(x.ingredients) ||
    x.ingredients.length !== recipe.slots.length ||
    ![x.steps, x.equipment, x.explanation, x.alternatives, x.allergenNotes, x.provenance].every(
      strings,
    ) ||
    !record(x.validation) ||
    x.validation.status !== 'valid' ||
    !Array.isArray(x.validation.issues) ||
    x.validation.issues.length
  )
    return false
  if (x.narrative !== undefined) {
    try {
      if (parseNarrative(x.narrative).name !== x.name) return false
    } catch {
      return false
    }
  }
  const actual: MixLine[] = []
  for (const p of x.ingredients) {
    if (
      !record(p) ||
      p.unit !== 'mL' ||
      typeof p.name !== 'string' ||
      !ingredients.some((i) => i.id === p.ingredientId && i.nameZh === p.name)
    )
      return false
    const l = { slotId: p.slotId, ingredientId: p.ingredientId, ml: p.amount }
    if (!line(l)) return false
    actual.push(l)
  }
  if (
    !recipe.tools.every((id, i) => Array.isArray(x.equipment) && x.equipment[i] === toolLabels[id]) ||
    (x.equipment as string[]).length !== recipe.tools.length
  )
    return false
  const s = x as unknown as AdvancedDrinkSpec
  const candidate: Candidate = {
    recipe,
    lines: s.recommendedRecipe,
    target: s.targetFlavor,
    score: 0,
    explanation: [],
  }
  const target = targetFlavor(
    { key: s.confirmedEmotion.lead, chord: s.confirmedEmotion.levels },
    s.tastePreferences,
  )?.target
  if (!target || axes.some((k) => Math.abs(target[k] - s.targetFlavor[k]) > 1e-5)) return false
  const check = assess(candidate, actual, s.ingredientConstraints, s.engineVersion === '2.0.0' ? 'recommendation' : 'receipt')
  return (
    check.valid &&
    check.totalMl === s.totalVolumeMl &&
    identity(s) === s.id &&
    assess(candidate, s.recommendedRecipe, s.ingredientConstraints).valid &&
    axes.every((k) => check.estimated[k] === s.estimatedFlavor[k]) &&
    JSON.stringify(check.steps) === JSON.stringify(s.steps) &&
    JSON.stringify(check.warnings) === JSON.stringify(s.allergenNotes) &&
    (s.narrative !== undefined || s.name === recipe.name)
  )
}
export function readDrinkSpec(value: unknown): value is AnyDrinkSpec {
  return validateDrinkSpec(value) || validateAdvancedSpec(value)
}
