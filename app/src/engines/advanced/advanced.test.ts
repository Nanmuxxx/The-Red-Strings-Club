import { describe, expect, it } from 'vitest'
import { ingredients, recipes } from '../../domain/mixology/library'
import { axes, type Candidate, type IngredientConstraints, type MixLine } from '../../domain/mixology/types'
import { ordering, type Entry } from '../../domain/model'
import { assess, availableSubstitutes, flavorDistance, recommend, recommendBase, searchLimits, targetFlavor } from '.'

const story = '散场后我还记得门边的灯。'
const entry: Entry = { key: 'spark', story, chord: [10, 0, 0, 0, 0, 0], alcohol: false }
const open: IngredientConstraints = { excluded: [], allergens: [], adultConfirmed: false }
const lookup = new Map(ingredients.map(item => [item.id, item]))
const only = (available: string[]): IngredientConstraints => ({ ...open, available })

function base(id: string): Candidate {
  const recipe = recipes.find(item => item.id === id)!
  return { recipe, lines: recipe.slots.map(s => ({ slotId: s.ingredientId, ingredientId: s.ingredientId, ml: s.ml })),
    target: targetFlavor(entry, {})!.target, score: 0, explanation: [] }
}

describe('可解释风味空间', () => {
  it('normalizes original levels before applying the versioned matrix and taste offsets', () => {
    const result = targetFlavor({ key: 'spark', chord: [7, 3, 0, 0, 0, 0] }, { spice: -1, body: 1 })!
    expect(result.base.acidity).toBeCloseTo(0.62 * 0.7 + 0.18 * 0.3)
    expect(result.target.spice).toBeCloseTo(0.76 * 0.7 + 0.04 * 0.3 - 0.26)
    expect(result.target.body).toBeCloseTo(result.base.body + 0.26)
    expect(result.changes).toHaveLength(2)
    expect(result.lead).toBe('spark')
    expect(targetFlavor({ key: 'warm', chord: [0, 7, 7, 0, 0, 0] }, {})?.lead).toBe('warm')
    expect(targetFlavor({ key: 'quiet' }, {})?.target).toEqual(targetFlavor({ key: 'quiet', chord: [0,0,0,0,10,0] }, {})?.target)
    expect(targetFlavor(entry, { spice: 1 })?.target.spice).toBe(1)
  })

  it('fails closed on silence, invalid keys, non-finite levels or preferences', () => {
    for (const chord of [[0,0,0,0,0,0], [11,0,0,0,0,0], [0.1,0,0,0,0,0], [NaN], []]) {
      expect(recommend({ ...entry, chord }, {}, open).candidates).toEqual([])
    }
    expect(recommend({ ...entry, key: 'toString' as Entry['key'] }, {}, open).candidates).toEqual([])
    for (const sweetness of [NaN, Infinity, -1.1]) expect(recommend(entry, { sweetness }, open).candidates).toEqual([])
    expect(recommend(entry, { salt: 1 } as object, open).candidates).toEqual([])
  })

  it('uses the poured volume; modest accents can register, and an empty glass reads zero', () => {
    const glass = base('orange-soda')
    const target = assess(glass, glass.lines, open)
    const early = assess(glass, glass.lines.map(l => l.ingredientId === 'orange' ? { ...l, ml: l.ml - 2 } : l), open)
    expect(early.valid).toBe(true)
    expect(early.totalMl).toBe(target.totalMl - 2)
    expect(early.estimated.acidity).toBeLessThan(target.estimated.acidity)
    const linear = glass.lines.reduce((sum, l) => sum + l.ml * lookup.get(l.ingredientId)!.flavorProfile.acidity, 0) / target.totalMl
    expect(target.estimated.acidity).toBeGreaterThan(linear)
    expect(Object.values(assess(glass, glass.lines.map(l => ({ ...l, ml: 0 })), open).estimated)).toEqual(Array(6).fill(0))
  })
})

describe('约束搜索与库回退', () => {
  it('makes reproducible choices for the same story that can change with tuning, preferences and stock', () => {
    const best = (e: Entry) => recommend(e, {}, open).candidates[0]
    expect(best(entry)).toEqual(best({ ...entry, story: '另一段故事；仍由已确认的弦决定。' }))
    expect(best(entry).lines).not.toEqual(best({ ...entry, key: 'quiet', chord: [0,0,0,0,10,0] }).lines)
    expect(recommend(entry, { spice: 1, sweetness: 1 }, open).candidates[0].lines)
      .not.toEqual(recommend(entry, { spice: -1, sweetness: -1 }, open).candidates[0].lines)
    const citrus = recommend(entry, {}, only(['orange', 'soda'])).candidates[0]
    const orchard = recommend(entry, {}, only(['apple', 'soda'])).candidates[0]
    expect(citrus.recipe.id).toBe('orange-soda')
    expect(orchard.lines.map(l => l.ingredientId)).toEqual(['apple', 'soda'])
    expect(orchard.explanation.join('')).toMatch(/鲜橙汁替为苹果汁/)
    expect(recommendBase(entry, {}, only(['apple', 'soda'])).candidates).toEqual([])
  })

  it('ranks independently reproducible scores and returns unmodified validated base fallback', () => {
    const result = recommend(entry, {}, open)
    expect(result.candidates.length).toBe(searchLimits.returned)
    for (const [i, candidate] of result.candidates.entries()) {
      const assessment = assess(candidate, candidate.lines, open)
      const swaps = candidate.lines.filter(l => l.ingredientId !== l.slotId).length
      const dev = candidate.lines.reduce((sum, l, j) => sum + Math.abs(l.ml - candidate.recipe.slots[j].ml), 0)
      expect(candidate.score).toBeCloseTo(flavorDistance(candidate.target, assessment.estimated) +
        swaps * 0.023 + 0.035 * dev / assessment.totalMl + candidate.recipe.tools.length * 0.001, 10)
      if (i) expect(candidate.score).toBeGreaterThanOrEqual(result.candidates[i - 1].score)
    }
    for (const candidate of recommendBase(entry, {}, open).candidates) {
      expect(candidate.lines).toEqual(base(candidate.recipe.id).lines)
      expect(assess(candidate, candidate.lines, open).valid).toBe(true)
    }
    const original = result.candidates[0].recipe.name
    result.candidates[0].recipe.name = 'stale UI'
    expect(recommend(entry, {}, open).candidates[0].recipe.name).toBe(original)
  })

  it('never relaxes tool, stock, ingredient or allergy filters, including unknown allergen information', () => {
    const problem = (limits: IngredientConstraints) => {
      const fail = recommend(entry, {}, limits)
      expect(fail.candidates).toHaveLength(0)
      expect(fail.issues.length).toBeGreaterThan(0)
    }
    problem(only([])); problem(only(['not-a-real-ingredient'])); problem({ ...open, tools: [] })
    problem({ ...only(['milk', 'espresso']), allergens: ['milk'] })
    problem({ ...only(['oat', 'espresso']), allergens: ['milk'] })
    problem({ ...open, allergens: ['unregistered-allergen'] })
    problem({ ...only(['orange', 'soda']), excluded: ['soda'] })
    problem({ ...open, excluded: Array(101).fill('milk') })
    const constrained = { ...open, allergens: ['milk'], excluded: ['apple'] }
    const legal = recommend(entry, {}, constrained).candidates
    expect(legal.length).toBeGreaterThan(0)
    for (const c of legal) for (const line of c.lines) {
      const ingredient = lookup.get(line.ingredientId)!
      expect(ingredient.id).not.toBe('apple')
      expect(ingredient.allergenStatus).toBe('single-ingredient')
      expect(ingredient.allergens).not.toContain('milk')
    }
  })

  it('keeps one fixed spirit measure in a 180 mL adult template and requires session confirmation', () => {
    const adult = { ...entry, alcohol: true }
    expect(recommend(adult, {}, open).candidates).toHaveLength(0)
    const permitted = { ...open, adultConfirmed: true }
    for (const key of ordering) {
      const choices = recommend({ ...adult, key, chord: ordering.map(k => k === key ? 10 : 0) }, {}, permitted).candidates
      expect(choices.length).toBeGreaterThan(0)
      for (const c of choices) {
        expect(c.recipe.category).toBe('cocktail')
        expect(c.lines.filter(l => lookup.get(l.ingredientId)!.alcoholic).map(l => l.ml)).toEqual([25])
        expect(assess(c, c.lines, permitted).totalMl).toBe(180)
        expect(assess(c, c.lines, open).valid).toBe(false)
      }
    }
    expect(recommend(entry, {}, permitted).candidates.every(c => c.recipe.category === 'zero-proof')).toBe(true)
  })
})

describe('实倒校验', () => {
  const glass = base('green-apple')
  const bad = (lines: MixLine[]) => {
    const result = assess(glass, lines, open)
    expect(result.valid).toBe(false)
    expect(result.steps).toEqual([])
    expect(result.issues.length).toBeGreaterThan(0)
  }
  it('rejects missing, extra, duplicate, unknown, unauthorized, mismeasured and misscaled ingredients', () => {
    for (const ml of [-1, NaN, Infinity, 4.5, 0, 301]) bad([{ ...glass.lines[0], ml }, ...glass.lines.slice(1)])
    bad(glass.lines.slice(1)); bad([...glass.lines, glass.lines[0]])
    for (const id of ['gin', 'milk', 'unknown']) bad(glass.lines.map((l,i) => i ? l : { ...l, ingredientId: id }))
    bad(glass.lines.map((l,i) => i ? l : { ...l, slotId: 'fake' }))
    bad(glass.lines.map(l => ({ ...l, unit: 'oz' })))
    expect(assess({ recipe: { ...glass.recipe, version: 'future' } }, glass.lines, open).valid).toBe(false)
    const ratios = glass.lines.map((l,i) => ({ ...l, ml: i === 0 ? glass.recipe.slots[i].minMl : glass.recipe.slots[i].maxMl }))
    expect(assess(glass, ratios, open).issues.join('')).toContain('比例')
    expect(assess(glass, glass.lines, { ...open, tools: ['glass'] }).valid).toBe(false)
  })

  it('offers only compatible substitutions, validates the changed glass and prints the actual measures', () => {
    const pantry = only(['oolong','apple','lemon'])
    expect(availableSubstitutes(glass, glass.lines, 'green-tea', pantry).map(i => i.id)).toEqual(['oolong'])
    const swapped = glass.lines.map(l => l.slotId === 'green-tea' ? { ...l, ml: l.ml - 2, ingredientId: 'oolong' } : l)
    const result = assess(glass, swapped, pantry)
    expect(result.valid).toBe(true)
    expect(result.steps.join('')).toContain('103 mL 乌龙茶汤')
    expect(result.steps.join('')).not.toContain('绿茶汤')
    expect(result.totalMl).toBe(178)
    expect(assess(glass, swapped, { ...pantry, excluded: ['oolong'] }).valid).toBe(false)
    const fizz = base('orange-soda')
    expect(assess(fizz, fizz.lines, open).steps.at(-1)).toContain('105 mL 无糖苏打水')
  })
})

it('checks every library base and 180 seeded mixed-emotion, pantry, preference and exclusion inputs', () => {
  for (const r of recipes) {
    const c = base(r.id)
    const result = assess(c, c.lines, { ...open, adultConfirmed: true })
    expect(result.issues, r.id).toEqual([])
    for (const line of c.lines) expect(result.steps.join('')).toContain(`${line.ml} mL ${lookup.get(line.ingredientId)!.nameZh}`)
  }
  let seed = 41
  const next = () => (seed = (1664525 * seed + 1013904223) >>> 0)
  for (let i = 0; i < 180; i++) {
    const chord = ordering.map(() => next() % 11)
    const e = { ...entry, chord, key: ordering[next() % 6], alcohol: i % 5 === 0 }
    const limits = { ...open, adultConfirmed: i % 2 === 0,
      available: i % 3 ? undefined : ingredients.filter(() => next() % 5 !== 0).map(x => x.id),
      excluded: [ingredients[next() % ingredients.length].id] }
    const taste = { [axes[next() % 6]]: next() % 3 - 1 }
    const choices = recommend(e, taste, limits)
    expect(choices.candidates.length).toBeLessThanOrEqual(searchLimits.returned)
    for (const c of choices.candidates) {
      const check = assess(c, c.lines, limits)
      expect(check.valid, check.issues.join(' ')).toBe(true)
      expect(check.totalMl).toEqual(c.lines.reduce((sum,l) => sum + l.ml, 0))
      expect(Object.values(check.estimated).every(value => Number.isFinite(value) && value >= 0 && value <= 1)).toBe(true)
      expect(c.lines.some(l => limits.excluded.includes(l.ingredientId))).toBe(false)
    }
  }
})
