import type { Assessment, Candidate, IngredientConstraints, IngredientData, MixLine, RecipeTemplate } from '../../domain/mixology/types'
import { constraintIssue, ingredientById, ingredientIssue, recipeById, slotOptions, toolsIssue } from './catalog'
import { estimateFlavor } from './flavor'

const labelNote = '风味为估计值。配料会随品牌变化，过敏原与交叉接触请核对实物标签。'
const zeroFlavor = () => estimateFlavor([], ingredientById)
const invalid = (issue: string): Assessment => ({
  valid: false, withinRecipeLimits: false, issues: [issue], warnings: [labelNote], totalMl: 0, estimated: zeroFlavor(), steps: [],
})
const goodAmount = (value: number) => Number.isSafeInteger(value) && value >= 0 && value <= 500

function preparationSteps(recipe: RecipeTemplate, measured: { item: IngredientData; ml: number }[]) {
  const steps = measured.filter(({ item }) => item.preparation.trim()).map(({ item }) =>
    `${item.nameZh}：${item.preparation}`)
  const list = (items: typeof measured) => items.map(({ item, ml }) => `${ml} mL ${item.nameZh}`).join('、')
  const still = measured.filter(({ item }) => !item.carbonated)
  const fizz = measured.filter(({ item }) => item.carbonated)
  if (recipe.method === 'shake') {
    steps.push(`量取${list(still)}，倒入摇壶，扣紧后轻摇混合，倒入杯中。`)
  } else {
    if (still.length) steps.push(`量取${list(still)}，倒入杯中${recipe.method === 'stir' ? '，用吧勺拌匀' : '，轻转杯身混匀'}。`)
    if (fizz.length) steps.push(`最后沿杯壁缓缓倒入${list(fizz)}，保留气泡。`)
  }
  return steps
}

/** Derive all quantities and preparation from registered slots, never from proposed narrative or caller-supplied steps. */
export function assess(
  candidate: Pick<Candidate, 'recipe'>,
  lines: MixLine[],
  limits: IngredientConstraints,
  purpose: 'recommendation' | 'receipt' = 'recommendation',
): Assessment {
  const problem = constraintIssue(limits)
  if (problem) return invalid(problem)
  const recipe = recipeById.get(candidate?.recipe?.id)
  if (!recipe || recipe.version !== candidate.recipe.version) return invalid('找不到这张配方的登记版本。')
  if (!Array.isArray(lines) || lines.length > 8 || recipe.slots.length > 8) return invalid('原料行数超出本杯范围。')
  const issues = new Set<string>()
  const recipeIssues = new Set<string>()
  const tools = toolsIssue(recipe, limits)
  if (tools) issues.add(tools)
  if (!['build', 'stir', 'shake'].includes(recipe.method)) issues.add('配方制作方法未登记。')
  const seenSlots = new Set<string>()
  const seenIngredients = new Set<string>()
  const measured: { item: IngredientData; ml: number }[] = []
  const validLines: MixLine[] = []
  const nominal = recipe.slots.reduce((sum, slot) => sum + slot.ml, 0)
  for (const line of lines) {
    if (!line || typeof line !== 'object') {
      issues.add('有一行原料无法识别。')
      continue
    }
    const slot = recipe.slots.find(s => s.ingredientId === line.slotId)
    const item = ingredientById.get(line.ingredientId)
    if (!item || !slot) {
      issues.add('杯中有未登记的原料或配方位置。')
      continue
    }
    if (seenSlots.has(line.slotId) || seenIngredients.has(item.id)) issues.add('配方位置或实际原料重复。')
    seenSlots.add(line.slotId)
    seenIngredients.add(item.id)
    const original = ingredientById.get(slot.ingredientId)
    if (!original || item.alcoholic !== original.alcoholic || (item.id !== slot.ingredientId &&
        !(slot.substitutes.includes(item.id) && original.substitutions.includes(item.id)))) issues.add(`${item.nameZh}不属于这处允许的替换。`)
    const issue = ingredientIssue(item, limits)
    if (issue) issues.add(issue)
    if ('unit' in line && line.unit !== 'mL') issues.add('本杯只接受已准备好液体的 mL 用量。')
    if (!goodAmount(line.ml)) {
      issues.add(`${item.nameZh}用量须为非负、有限的整数毫升。`)
      continue
    }
    validLines.push(line)
    if (line.ml > 0) measured.push({ item, ml: line.ml })
    if (line.ml === 0) issues.add('还差' + item.nameZh + '。')
    if (line.ml < slot.minMl || line.ml > slot.maxMl) {
      recipeIssues.add(`${item.nameZh}实倒 ${line.ml} mL，本方范围 ${slot.minMl}–${slot.maxMl} mL。`)
    }
    if (item.alcoholic && line.ml !== slot.ml) recipeIssues.add('含酒精基底需保持配方固定量。')
    if (recipe.method === 'shake' && item.carbonated) issues.add('气泡原料不能放入密闭摇壶。')
  }
  if (recipe.slots.some(slot => !seenSlots.has(slot.ingredientId))) issues.add('杯中缺少配方所需原料。')
  if (!measured.some(({ item }) => ['base', 'mixer', 'spirit'].includes(item.role))) issues.add('本杯缺少基底或调和原料。')
  const spirits = measured.filter(({ item }) => item.alcoholic)
  if (recipe.category === 'cocktail' ? spirits.length !== 1 || !limits.adultConfirmed : spirits.length !== 0) {
    issues.add('饮品类别与含酒精基底或成年确认不符。')
  }
  const totalMl = validLines.reduce((sum, line) => sum + line.ml, 0)
  if (totalMl < Math.ceil(nominal * 0.75) || totalMl > Math.floor(nominal * 1.25)) recipeIssues.add(`这张配方以 ${nominal} mL 为一杯，当前总量超出制作范围。`)
  if (recipe.category === 'cocktail' && totalMl < nominal) recipeIssues.add('整杯调和液需达到基础配方容量。')
  if (totalMl > 0) for (const line of validLines) {
    const slot = recipe.slots.find(s => s.ingredientId === line.slotId)!
    // Compare actual shares to the template envelope, even if individual amounts are within limits.
    if (line.ml * nominal < slot.minMl * totalMl || line.ml * nominal > slot.maxMl * totalMl) {
      recipeIssues.add(`${ingredientById.get(line.ingredientId)!.nameZh}占整杯的比例超出本方范围。`)
    }
  }
  const withinRecipeLimits = !issues.size && !recipeIssues.size
  if (purpose === 'recommendation') for (const issue of recipeIssues) issues.add(issue)
  const valid = !issues.size
  return {
    valid, withinRecipeLimits, issues: [...issues], warnings: [labelNote], totalMl,
    estimated: estimateFlavor(validLines, ingredientById),
    steps: valid ? preparationSteps(recipe, measured) : [],
  }
}

export function availableSubstitutes(candidate: Pick<Candidate, 'recipe'>, lines: MixLine[], slotId: string, limits: IngredientConstraints): IngredientData[] {
  const recipe = recipeById.get(candidate?.recipe?.id)
  if (constraintIssue(limits) || !recipe || recipe.version !== candidate.recipe.version || toolsIssue(recipe, limits) ||
      (recipe.category === 'cocktail' && !limits.adultConfirmed)) return []
  const slot = recipe.slots.find(s => s.ingredientId === slotId)
  if (!slot) return []
  const used = new Set(lines.filter(line => line.slotId !== slotId).map(line => line.ingredientId))
  return slotOptions(slot, limits).filter(item => !used.has(item.id) && !(item.carbonated && recipe.method === 'shake'))
}
