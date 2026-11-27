import type { DrinkSpec } from './model'

type Formula = Pick<DrinkSpec, 'baseRecipeId' | 'category' | 'stage' | 'confirmedEmotion' | 'ingredients'>

/** Wire-format 1.0 identity, derived solely from the snapshot. */
export function formulaId(formula: Formula): string {
  const quantities = formula.ingredients.map(part => part.ingredientId + ':' + part.amount).join(',')
  return [formula.baseRecipeId, formula.category, formula.stage, formula.confirmedEmotion.levels.join('-'), quantities].join('/')
}
