import type { Entry } from '../../domain/model'
import { axes, type Candidate, type FlavorVector, type IngredientConstraints, type MixLine, type RecipeTemplate,
  type SearchResult, type TastePreferences } from '../../domain/mixology/types'
import { initialRecipeIds, recipes } from '../../domain/mixology/library'
import { constraintIssue, ingredientById, ingredientIssue, slotOptions, toolsIssue } from './catalog'
import { axisNames, flavorDistance, targetFlavor } from './flavor'
import { contrastPenalty, flavorContrasts, type FlavorContrast } from './semantic-mapper'
import { assess } from './validator'

/** A work budget keeps the same inputs reproducible on a phone and on a desktop. */
export const searchLimits = { templates: 50, slots: 8, slotVisits: 96, substitutions: 4, variants: 49, returned: 5 } as const

function measuredVariants(lines: MixLine[], recipe: RecipeTemplate, adaptiveCocktail: boolean): MixLine[][] {
  const variants = [lines]
  // Count both directions for every pair before trying a larger transfer.
  const amounts = adaptiveCocktail ? [2, 5, 10, 15] : [5]
  for (const ml of amounts) {
    for (const [from, donor] of lines.entries()) {
      if (ingredientById.get(donor.ingredientId)?.alcoholic || donor.ml - ml < recipe.slots[from].minMl) continue
      for (const [to, receiver] of lines.entries()) {
        if (from === to || ingredientById.get(receiver.ingredientId)?.alcoholic || receiver.ml + ml > recipe.slots[to].maxMl) continue
        variants.push(lines.map((line, i) => ({ ...line, ml: line.ml + (i === from ? -ml : i === to ? ml : 0) })))
        if (variants.length >= (adaptiveCocktail ? searchLimits.variants : 17)) return variants
      }
    }
  }
  return variants
}

function assignments(recipe: RecipeTemplate, limits: IngredientConstraints, reasons: Set<string>) {
  const choices = recipe.slots.map(slot => {
    const options = slotOptions(slot, limits).filter(item => !(recipe.method === 'shake' && item.carbonated))
    if (!options.length) {
      const original = ingredientById.get(slot.ingredientId)
      reasons.add(original ? ingredientIssue(original, limits) ?? '缺少兼容的替换。' : '基础原料缺少登记。')
    }
    return options
  })
  const combinations: MixLine[][] = []
  if (choices.some(items => !items.length)) return combinations
  const used = new Set<string>()
  const lines: MixLine[] = []
  let visits = 0
  function walk(index: number) {
    if (index === choices.length) {
      combinations.push(lines.map(line => ({ ...line })))
      return
    }
    const slot = recipe.slots[index]
    // Prefer the original whenever available. Alternatives become relevant for a restricted pantry.
    for (const item of choices[index]) {
      if (combinations.length >= searchLimits.substitutions || ++visits > searchLimits.slotVisits) return
      if (used.has(item.id)) continue
      lines.push({ slotId: slot.ingredientId, ingredientId: item.id, ml: slot.ml })
      used.add(item.id)
      const before = combinations.length
      walk(index + 1)
      used.delete(item.id)
      lines.pop()
      if (item.id === slot.ingredientId && combinations.length > before) break
    }
  }
  walk(0)
  if (!combinations.length) reasons.add('可用原料无法组成完整、互不重复的配方位置。')
  return combinations
}

type Target = NonNullable<ReturnType<typeof targetFlavor>>

function bestForRecipe(recipe: RecipeTemplate, target: Target, options: MixLine[][], limits: IngredientConstraints, baseOnly: boolean, adaptiveCocktail: boolean, contrasts: FlavorContrast[]) {
  let best: Candidate | undefined
  const nominal = recipe.slots.reduce((sum, slot) => sum + slot.ml, 0)
  for (const assignment of options) {
    for (const lines of baseOnly ? [assignment] : measuredVariants(assignment, recipe, adaptiveCocktail)) {
      const result = assess({ recipe }, lines, limits)
      if (!result.valid) continue
      const distance = flavorDistance(target.target, result.estimated)
      const swaps = lines.filter(line => line.ingredientId !== line.slotId)
      const deviation = lines.reduce((sum, line, i) => sum + Math.abs(line.ml - recipe.slots[i].ml), 0)
      const contrast = contrastPenalty(target.target, result.estimated, contrasts)
      const score = distance + contrast + swaps.length * 0.023 + deviation / nominal * 0.035 + recipe.tools.length * 0.001
      if (best && best.score <= score) continue
      const directions = axes.filter(axis => result.estimated[axis] > 0).sort((a, b) => target.target[b] - target.target[a]).slice(0, 2)
      const notes = directions.map(axis => {
        const dominant = lines.reduce((a, b) =>
          a.ml * ingredientById.get(a.ingredientId)!.flavorProfile[axis] >= b.ml * ingredientById.get(b.ingredientId)!.flavorProfile[axis] ? a : b)
        return `${axisNames[axis]}主要来自${ingredientById.get(dominant.ingredientId)!.nameZh}`
      })
      const replacements = swaps.map(line => {
        const original = ingredientById.get(line.slotId)!
        const reason = ingredientIssue(original, limits) ?? '原方原料在本组无法搭配。'
        return `${reason}这处将${original.nameZh}替为${ingredientById.get(line.ingredientId)!.nameZh}。`
      })
      const explanation = [
        notes.join('，') + '。',
        `按你的六弦与口味，这杯的六维风味距离为 ${distance.toFixed(3)}（越小越接近）。`,
        `排序得分 ${score.toFixed(3)}，含替换 ${swaps.length} 处、相对原方改动 ${deviation} mL 及 ${recipe.tools.length} 件工具的折算；分数越低越靠前。`,
        ...contrastNotes(contrasts, target.target, result.estimated, contrast),
        target.changes.length ? '口味修正（内部刻度）：' + target.changes.join('、') + '。' : '这杯沿用六弦原来的目标风味。',
        ...replacements,
        `整杯 ${nominal} mL，${deviation ? ('从一种原料移出 ' + deviation / 2 + ' mL，补给另一种。') : '沿用基础配方的量。'}各项用量与占比均在本方范围内。`,
      ]
      best = { recipe, lines, target: target.target, score, explanation }
    }
  }
  return best
}

function contrastNotes(contrasts: FlavorContrast[], target: FlavorVector, estimated: FlavorVector, penalty: number) {
  if (!contrasts.length) return []
  const pair = contrasts.reduce((loudest, other) => other.weight > loudest.weight ? other : loudest)
  const readings = [pair.first, pair.second].map(axis =>
    `${axisNames[axis]}目标 ${Math.round(target[axis] * 100)}、杯中预计 ${Math.round(estimated[axis] * 100)}`)
  return [`这组弦最想兼顾的两味是${readings.join('，')}。各组反差风味的不足给排序得分增加了 ${penalty.toFixed(3)}。`]
}

function search(entry: Entry, preferences: TastePreferences, limits: IngredientConstraints, baseOnly: boolean): SearchResult {
  const failure = (issue: string) => ({ candidates: [], issues: [issue] })
  const issue = constraintIssue(limits)
  if (issue) return failure(issue)
  if (!entry || typeof entry.alcohol !== 'boolean') return failure('请明确选择饮品类别。')
  if (entry.alcohol && !limits.adultConfirmed) return failure('请先确认成年，或选择无酒精饮品。')
  const target = targetFlavor(entry, preferences)
  if (!target) return failure('请确认至少一根有效的情绪弦及有效的口味刻度。')
  const category = entry.alcohol ? 'cocktail' : 'zero-proof'
  const reasons = new Set<string>()
  const candidates: Candidate[] = []
  const adaptiveCocktail = category === 'cocktail' && !!entry.adaptive
  const contrasts = entry.adaptive ? flavorContrasts(entry.adaptive, entry.alcohol) : []
  const library = recipes.filter(row => row.category === category && (adaptiveCocktail || initialRecipeIds.has(row.id)))
  for (const recipe of library.slice(0, searchLimits.templates)) {
    if (!recipe.slots.length || recipe.slots.length > searchLimits.slots) continue
    const missingTool = toolsIssue(recipe, limits)
    if (missingTool) {
      reasons.add(missingTool)
      continue
    }
    const options = assignments(recipe, limits, reasons)
    const usable = baseOnly ? options.filter(lines => lines.every(line => line.ingredientId === line.slotId)) : options
    const best = bestForRecipe(recipe, target, usable, limits, baseOnly, adaptiveCocktail, contrasts)
    if (best) candidates.push(best)
  }
  // A stable ASCII id tie-break makes selection independent of locale.
  candidates.sort((a, b) => a.score - b.score || (a.recipe.id < b.recipe.id ? -1 : a.recipe.id > b.recipe.id ? 1 : 0))
  if (candidates.length) return { candidates: structuredClone(candidates.slice(0, searchLimits.returned)), issues: [] }
  return { candidates: [], issues: ['在当前原料与工具条件下，未找到通过校验的配方。', ...[...reasons].slice(0, 3)] }
}

export function recommend(entry: Entry, preferences: TastePreferences, limits: IngredientConstraints) {
  return search(entry, preferences, limits, false)
}

/** An unadjusted, completely validated library formula, subject to exactly the same hard constraints. */
export function recommendBase(entry: Entry, preferences: TastePreferences, limits: IngredientConstraints) {
  return search(entry, preferences, limits, true)
}
