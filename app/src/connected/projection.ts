import { leadLabel } from '../integration/drink-strings'
import type { DrinkSpec } from '../domain/model'
import { recipes } from '../domain/mixology/library'
import { axes, type FlavorVector } from '../domain/mixology/types'
import type { AnyDrinkSpec } from '../domain/mixology/spec'
import { parseProfile, type PantryProfile } from '../features/private-pantry/profile'
import { blankAnnotation, savedDrink, type SavedDrink } from '../services/storage/archive-format'

export type Kind = 'archive' | 'pantry'
export type CloudValue = SavedDrink | PantryProfile | null
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v)
}
function vector(v: FlavorVector): FlavorVector {
  return Object.fromEntries(axes.map(k => [k, v[k]])) as FlavorVector
}

function classicStrings(emotion: DrinkSpec['confirmedEmotion']): DrinkSpec['confirmedEmotion'] {
  return {source:'confirmed', lead:emotion.lead, levels:[...emotion.levels]}
}
/** Project known recipe fields. Optional AI naming contains a dialogue line that can echo the story. */
function publicDrink(d: AnyDrinkSpec): AnyDrinkSpec {
  const common = {
    id:d.id, stage:d.stage, category:d.category, totalVolumeMl:d.totalVolumeMl,
    storySummary:'这一杯想留下' + leadLabel(d) + '。',
    steps:[...d.steps], alternatives:[...d.alternatives], allergenNotes:[...d.allergenNotes],
  }
  if (d.schemaVersion === '1.0') return {...common, schemaVersion:'1.0', baseRecipeId:d.baseRecipeId,
    confirmedEmotion:classicStrings(d.confirmedEmotion),
    name:d.name, targetFlavor:{notes:[...d.targetFlavor.notes],accent:d.targetFlavor.accent,accentShare:d.targetFlavor.accentShare},
    ingredients:d.ingredients.map(({ingredientId,name,amount,unit}) => ({ingredientId,name,amount,unit})),
    validation:{status:d.validation.status,issues:[...d.validation.issues]} }
  const constraints = d.ingredientConstraints
  const recipe = {...common, stage:'final' as const, baseRecipeId:d.baseRecipeId,
    matrixVersion:d.matrixVersion, engineVersion:d.engineVersion, ingredientDatabaseVersion:d.ingredientDatabaseVersion,
    recipeLibraryVersion:d.recipeLibraryVersion, recipeVersion:d.recipeVersion,
    name:recipes.find(r => r.id === d.baseRecipeId && r.version === d.recipeVersion)!.name,
    targetFlavor:vector(d.targetFlavor), estimatedFlavor:vector(d.estimatedFlavor),
    tastePreferences:Object.fromEntries(axes.filter(k => d.tastePreferences[k] !== undefined).map(k => [k,d.tastePreferences[k]])),
    ingredientConstraints:{
      ...(constraints.available ? {available:[...constraints.available]} : {}),
      ...(constraints.tools ? {tools:[...constraints.tools]} : {}),
      excluded:[...constraints.excluded], allergens:[...constraints.allergens], adultConfirmed:constraints.adultConfirmed,
    },
    recommendedRecipe:d.recommendedRecipe.map(({slotId,ingredientId,ml}) => ({slotId,ingredientId,ml})),
    ingredients:d.ingredients.map(({slotId,ingredientId,name,amount,unit}) => ({slotId,ingredientId,name,amount,unit})),
    equipment:[...d.equipment], explanation:[...d.explanation], provenance:[...d.provenance],validation:{status:'valid' as const,issues:[]},
  }
  if (d.schemaVersion === '2.0') return {...recipe, schemaVersion:'2.0', confirmedEmotion:classicStrings(d.confirmedEmotion)}
  return {...recipe, schemaVersion:'3.0', matrixVersion:d.matrixVersion, confirmedEmotion:{
    schemaVersion:'adaptive-1', strings:d.confirmedEmotion.strings.map(s => ({
      id:s.id, labelZh:s.labelZh, labelEn:s.labelEn, confirmedIntensity:s.confirmedIntensity,
      suggestedIntensity:s.suggestedIntensity, source:s.source, rationale:'', flavorIntent:[...s.flavorIntent],
    })),
  }}
}
export function projectArchive(row: SavedDrink): SavedDrink {
  if (!savedDrink(row)) throw Error('收藏配方无法验证。')
  const {favorite,tags,inscription} = row.annotation ?? blankAnnotation()
  return {archiveVersion:3,id:row.id,createdAt:row.createdAt,drink:publicDrink(row.drink),annotation:{favorite,tags:[...tags],inscription}}
}
/** Exact projection on both endpoints. Unknown nested properties cannot smuggle story, dialogue or credentials. */
export function validCloudValue(kind: Kind, id: string, value: unknown): boolean {
  if (typeof id !== 'string' || !id || id.length > 200 || (kind !== 'archive' && kind !== 'pantry') ||
      (kind === 'pantry' && id !== 'profile')) return false
  if (value === null) return true
  try {
    if (kind === 'pantry') return canonical(value) === canonical(parseProfile(JSON.stringify(value)))
    return savedDrink(value) && value.id === id && canonical(projectArchive(value)) === canonical(value)
  } catch { return false }
}
