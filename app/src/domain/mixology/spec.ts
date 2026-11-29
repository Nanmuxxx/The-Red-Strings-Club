import { ADAPTIVE_MAPPING_VERSION, COCKTAIL_MAPPING_VERSION, leadAdaptiveString, parseAdaptiveProfile, type AdaptiveEmotionProfile } from '../adaptive'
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
  RECIPE_LIBRARY_VERSION, PREVIOUS_RECIPE_LIBRARY_VERSION, initialRecipeIds,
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
export interface AdaptiveDrinkSpec extends Omit<AdvancedDrinkSpec, 'schemaVersion' | 'confirmedEmotion' | 'matrixVersion'> {
  schemaVersion: '3.0'
  confirmedEmotion: AdaptiveEmotionProfile
  matrixVersion: typeof ADAPTIVE_MAPPING_VERSION | typeof COCKTAIL_MAPPING_VERSION
}
export type AnyAdvancedDrinkSpec = AdvancedDrinkSpec | AdaptiveDrinkSpec
export type AnyDrinkSpec = DrinkSpec | AnyAdvancedDrinkSpec

const flavorNames = axisNames
export function flavorNotes(profile: FlavorVector) {
  return [...axes]
    .sort((a, b) => profile[b] - profile[a])
    .slice(0, 2)
    .map((axis) => flavorNames[axis])
    .join(' · ')
}

function identity(s: AnyAdvancedDrinkSpec) {
  // A canonical fingerprint of the inputs and the two distinct pours, independent of narration.
  return JSON.stringify([
    s.schemaVersion === '2.0' ? 2 : 3,
    s.baseRecipeId,
    s.recipeVersion,
    s.category,
    ...(s.schemaVersion === '2.0' ? [s.confirmedEmotion.lead, s.confirmedEmotion.levels] : [
      s.matrixVersion, s.confirmedEmotion.strings.map(row => [
        row.id, row.labelZh, row.labelEn, row.suggestedIntensity, row.confirmedIntensity, row.flavorIntent, row.source,
      ]),
    ]),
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

function expression(entry: Entry) {
  if (entry.adaptive !== undefined) {
    const confirmedEmotion = parseAdaptiveProfile(entry.adaptive, 'confirmed')
    // Explanations can quote private story text. Only the confirmed expression belongs to a receipt.
    confirmedEmotion.strings.forEach(row => { row.rationale = '' })
    return { schemaVersion: '3.0' as const, matrixVersion: entry.alcohol ? COCKTAIL_MAPPING_VERSION : ADAPTIVE_MAPPING_VERSION, confirmedEmotion,
      storySummary: '这一杯想留下' + leadAdaptiveString(confirmedEmotion)!.labelZh + '。' }
  }
  const levels = entry.chord?.slice() ?? ordering.map((key) => (key === entry.key ? 10 : 0))
  const lead = chordInfo({ key: entry.key, chord: levels })?.main
  if (!lead) throw new RangeError('请先确认本杯的情绪弦。')
  return { schemaVersion: '2.0' as const, matrixVersion: MATRIX_VERSION,
    confirmedEmotion: { source: 'confirmed' as const, levels, lead },
    storySummary: '这一杯想留下' + voices[lead].label + '。' }
}

function buildSpec(
  entry: Entry,
  preferences: TastePreferences,
  constraints: IngredientConstraints,
  candidate: Candidate,
  lines: MixLine[],
  preview: Assessment,
): AnyAdvancedDrinkSpec {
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
  if (
    !recipe ||
    !mapped ||
    !samePreview ||
    axes.some((k) => mapped.target[k] !== candidate.target[k]) ||
    !actual.valid ||
    !recommendation.valid ||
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
  const spec: AnyAdvancedDrinkSpec = {
    ...expression(entry),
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

type BuildArgs = Parameters<typeof buildSpec>

export function buildAdvancedSpec(...args: BuildArgs): AdvancedDrinkSpec {
  const spec = buildSpec(...args)
  if (spec.schemaVersion !== '2.0') throw new RangeError('请使用自适应酒单。')
  return spec
}
export function buildAdaptiveSpec(...args: BuildArgs): AdaptiveDrinkSpec {
  const spec = buildSpec(...args)
  if (spec.schemaVersion !== '3.0') throw new RangeError('请先确认故事的情绪弦。')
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
function validateMeasuredSpec(x: unknown): x is AnyAdvancedDrinkSpec {
  if (
    !record(x) ||
    (x.schemaVersion !== '2.0' && x.schemaVersion !== '3.0') ||
    (x.schemaVersion === '2.0' ? x.matrixVersion !== MATRIX_VERSION :
      x.matrixVersion !== ADAPTIVE_MAPPING_VERSION && !(x.category === 'cocktail' && x.matrixVersion === COCKTAIL_MAPPING_VERSION)) ||
    (x.engineVersion !== '2.0.0' && x.engineVersion !== '2.1.0') ||
    x.stage !== 'final' ||
    x.ingredientDatabaseVersion !== INGREDIENT_DATABASE_VERSION ||
    (x.recipeLibraryVersion !== RECIPE_LIBRARY_VERSION && !(x.recipeLibraryVersion === PREVIOUS_RECIPE_LIBRARY_VERSION &&
      typeof x.baseRecipeId === 'string' && initialRecipeIds.has(x.baseRecipeId) && x.matrixVersion !== COCKTAIL_MAPPING_VERSION)) ||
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
    !record(c) ||
    typeof c.adultConfirmed !== 'boolean' ||
    !strings(c.allergens) ||
    !strings(c.excluded) ||
    (c.tools !== undefined && !strings(c.tools)) ||
    (c.available !== undefined && !strings(c.available))
  )
    return false
  if (x.schemaVersion === '3.0') {
    try {
      const confirmed = parseAdaptiveProfile(e, 'confirmed')
      if (confirmed.strings.some(row => row.rationale !== '') ||
          x.storySummary !== '这一杯想留下' + leadAdaptiveString(confirmed)!.labelZh + '。') return false
    } catch { return false }
  } else if (e.source !== 'confirmed' || !validLevels(e.levels) ||
      !ordering.some(k => k === e.lead) ||
      chordInfo({key: e.lead as Entry['key'], chord: e.levels})?.main !== e.lead) return false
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
  const s = x as unknown as AnyAdvancedDrinkSpec
  const candidate: Candidate = {
    recipe,
    lines: s.recommendedRecipe,
    target: s.targetFlavor,
    score: 0,
    explanation: [],
  }
  const target = targetFlavor(
    s.schemaVersion === '3.0' ? { adaptive: s.confirmedEmotion, alcohol: s.matrixVersion === COCKTAIL_MAPPING_VERSION } : { key: s.confirmedEmotion.lead, chord: s.confirmedEmotion.levels },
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
export function validateAdvancedSpec(value: unknown): value is AdvancedDrinkSpec {
  return record(value) && value.schemaVersion === '2.0' && validateMeasuredSpec(value)
}
export function validateAdaptiveSpec(value: unknown): value is AdaptiveDrinkSpec {
  return record(value) && value.schemaVersion === '3.0' && validateMeasuredSpec(value)
}
export function readDrinkSpec(value: unknown): value is AnyDrinkSpec {
  return validateDrinkSpec(value) || validateMeasuredSpec(value)
}
