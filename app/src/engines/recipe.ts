import { ingredientFor, menu, voices } from '../domain/catalog'
import { ordering, type BaseRecipe, type DrinkSpec, type Entry, type Portion, type RecipeStage } from '../domain/model'
import { chordInfo } from './emotion'
import { formulaId } from '../domain/formula-id'

export function tunedExtras(entry: Entry, drink: BaseRecipe) {
  const parts: Portion[] = drink.extras.map(([name, ml]) => [name, ml])
  const chord = chordInfo(entry)
  if (!chord || chord.ranked.length === 1) return { parts, how: '' }
  const companions = chord.ranked.slice(1)
  const accent = voices[companions[0].key]
  const donor = parts[0][1] > parts[1][1] ? parts[0] : parts[1]
  const weightedDose = companions.reduce((n, item) => n + item.fraction * voices[item.key].dose, 0)
  const ml = Math.min(Math.round(donor[1] * 0.64), Math.max(1, Math.round(weightedDose)))
  donor[1] -= ml
  parts.push([accent.note, ml])
  const how = '「' + voices[chord.main].label + '」定下主味；「' + accent.label + '」带入 '
    + ml + ' mL ' + accent.note + '，替换同量' + donor[0] + '。'
    + (companions.length > 1 ? '其余伴弦一同决定替换量。' : '')
  return { parts, how }
}

function recommended(entry: Entry) {
  if (!Object.hasOwn(menu, entry.key)) throw new RangeError('未知主弦')
  const chord = chordInfo(entry)
  if (entry.chord !== undefined && !chord) throw new RangeError('请先拨响一根有效的情绪弦')
  const key = chord?.main ?? entry.key
  const drink = menu[key]
  const { parts, how } = tunedExtras(entry, drink)
  const all: Portion[] = [[drink.base[entry.alcohol ? 1 : 0], entry.alcohol ? 30 : 45], ...parts]
  const amounts = new Map<string, number>()
  for (const [name, ml] of all) amounts.set(name, (amounts.get(name) ?? 0) + ml)
  return { key, drink, chord, ingredients: [...amounts.entries()], how }
}

function stepsFor(items: Portion[]): string[] {
  const positive = items.filter(([, ml]) => ml > 0)
  const still = positive.filter(([name]) => !ingredientFor(name).carbonated)
  const fizz = positive.filter(([name]) => ingredientFor(name).carbonated)
  const phrase = (parts: Portion[]) => parts.map(([name, ml]) => ml + ' mL ' + name).join('、')
  const steps = ['取一个约 300 mL 的玻璃杯，放入半杯冰块。']
  if (still.length) steps.push('量取' + phrase(still) + '，倒入杯中，用勺子搅匀。')
  if (fizz.length) steps.push('沿杯壁慢慢倒入' + phrase(fizz) + '。用勺子从杯底轻提一次，保留气泡。')
  else if (still.length) steps.push('用长勺沿杯壁轻搅 5 圈，尝一口，再按喜好补一点冷茶。')
  return steps
}

function resolve(entry: Entry, stage: RecipeStage) {
  const data = recommended(entry)
  if (stage !== 'recommended') {
    const amounts = entry.amounts
    if (!amounts || amounts.length !== data.ingredients.length) throw new RangeError('实际用量与原料表长度不一致')
    data.ingredients = data.ingredients.map(([name, suggested], index) => {
      const amount = amounts[index]
      // The original slow-pour cap may be a half mL. On release v0.1 rounds it.
      const max = Math.round(Math.min(200, suggested * 1.5))
      if (!Number.isInteger(amount) || amount < 0 || amount > max) throw new RangeError('实际用量超出本杯允许范围')
      if (stage === 'final' && amount < 1) throw new RangeError('还有原料没有倒入')
      return [name, amount]
    })
  }
  return { ...data, steps: stepsFor(data.ingredients) }
}

/** Compatibility view for the existing tuning controls and Canvas renderer. */
export function recipeData(entry: Entry) {
  return resolve(entry, entry.amounts ? 'actual' : 'recommended')
}

export function buildDrinkSpec(entry: Entry, stage: RecipeStage): DrinkSpec {
  const { key, drink, chord, ingredients, steps } = resolve(entry, stage)
  const levels = entry.chord ? [...entry.chord] : ordering.map(id => id === key ? 10 : 0)
  const companion = chord?.ranked[1]
  const amounts = ingredients.map(([, ml]) => ml)
  const incomplete = amounts.some(ml => ml === 0)
  const category = entry.alcohol ? 'cocktail' : 'zero-proof'
  const measured = ingredients.map(([name, amount]) => ({
    ingredientId: ingredientFor(name).id, name, amount, unit: 'mL' as const,
  }))
  const confirmedEmotion = { source: 'confirmed' as const, levels, lead: key }
  return {
    schemaVersion: '1.0',
    id: formulaId({ baseRecipeId: key, category, stage, confirmedEmotion, ingredients: measured }),
    baseRecipeId: key, stage, category, name: drink.name,
    // A coarse mood description keeps the raw autobiographical text out of the protocol.
    storySummary: '这一杯想留下' + voices[key].label + '。',
    confirmedEmotion,
    targetFlavor: {
      notes: drink.flavor.split(' · '),
      accent: companion ? voices[companion.key].note : null,
      accentShare: companion?.fraction ?? 0,
    },
    ingredients: measured,
    totalVolumeMl: amounts.reduce((sum, ml) => sum + ml, 0),
    steps, alternatives: [drink.swap],
    allergenNotes: ['果汁、茶饮及预调汽水的成分因品牌而异，请按个人过敏史核对所用产品标签。'],
    validation: incomplete
      ? { status: 'incomplete', issues: ['还有原料没有倒入'] }
      : { status: 'valid', issues: [] },
  }
}
