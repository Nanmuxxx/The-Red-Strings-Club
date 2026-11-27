import { ingredients, recipes } from '../../domain/mixology/library'
import type { IngredientConstraints, IngredientData, RecipeTemplate } from '../../domain/mixology/types'

export const ingredientById = new Map(ingredients.map(item => [item.id, item]))
export const recipeById = new Map(recipes.map(item => [item.id, item]))
export const knownAllergens = new Set(ingredients.flatMap(item => item.allergens))

// Input limits apply before scanning arrays, including on imported game states.
export function constraintIssue(input: IngredientConstraints): string | null {
  if (!input || typeof input !== 'object' || typeof input.adultConfirmed !== 'boolean') return '请重新确认原料与成年选项。'
  const list = (value: unknown): value is string[] => Array.isArray(value) && value.length <= 100 &&
    Array.from(value).every(id => typeof id === 'string' && id.length > 0 && id.length <= 80)
  if (!list(input.excluded) || !list(input.allergens) ||
      (input.available !== undefined && !list(input.available)) ||
      (input.tools !== undefined && !list(input.tools))) return '原料或工具条件格式无效。'
  if (input.allergens.some(id => !knownAllergens.has(id))) return '原料库缺少所选过敏原资料，无法核实。'
  return null
}

export function ingredientIssue(item: IngredientData, limits: IngredientConstraints): string | null {
  if (item.unit !== 'mL') return '原料单位与量杯不符。'
  if (item.alcoholic && !limits.adultConfirmed) return '含酒精原料需要会话内成年确认。'
  if (limits.excluded.includes(item.id)) return `你已排除${item.nameZh}。`
  if (limits.available && !limits.available.includes(item.id)) return `手边缺少${item.nameZh}。`
  if (limits.allergens.some(id => item.allergens.includes(id))) return `${item.nameZh}与所选过敏原冲突。`
  if (limits.allergens.length && item.allergenStatus !== 'single-ingredient') return `${item.nameZh}的配料和过敏原需要核对实物标签。`
  return null
}

export function toolsIssue(recipe: RecipeTemplate, limits: IngredientConstraints): string | null {
  return limits.tools && recipe.tools.some(tool => !limits.tools!.includes(tool))
    ? '手边的工具不足以完成这张配方。' : null
}

export function slotOptions(slot: RecipeTemplate['slots'][number], limits: IngredientConstraints): IngredientData[] {
  const original = ingredientById.get(slot.ingredientId)
  if (!original) return []
  return [original.id, ...slot.substitutes.filter(id => original.substitutions.includes(id))]
    .map(id => ingredientById.get(id))
    .filter((item): item is IngredientData => Boolean(item && item.alcoholic === original.alcoholic && !ingredientIssue(item, limits)))
}
