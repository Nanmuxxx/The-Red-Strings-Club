import { describe, expect, it } from 'vitest'
import { recommend, assess } from '../../engines/advanced'
import { buildAdvancedSpec, readDrinkSpec } from './spec'
import type { Entry } from '../model'

const entry: Entry = { key: 'rain', chord: [0, 10, 0, 0, 0, 0], alcohol: false, story: '私人故事' }
const limits = { allergens: [], excluded: [], adultConfirmed: false, available: ['apple', 'soda'] }
function glass() {
  const best = recommend(entry, {}, limits).candidates[0]
  const poured = best.lines.map((l) => ({ ...l }))
  poured[0].ml -= 3
  const check = assess(best, poured, limits)
  return { best, poured, check, drink: buildAdvancedSpec(entry, {}, limits, best, poured, check) }
}
describe('sealed advanced cup', () => {
  it('preserves recommendation and actual quantities independently after a pantry substitution', () => {
    const { poured, drink, best } = glass()
    const saved = structuredClone(drink)
    best.lines[0].ml = 1
    poured[0].ml = 2
    expect(readDrinkSpec(saved)).toBe(true)
    expect(drink).toEqual(saved)
    expect(drink.ingredients[0].amount).toBe(drink.recommendedRecipe[0].ml - 3)
    expect(drink.recommendedRecipe[0]).toMatchObject({ ingredientId: 'apple', slotId: 'orange' })
    expect(JSON.stringify(drink)).not.toContain(entry.story)
  })
  it('reads personal measures with their own engine revision while preserving older receipt checks', () => {
    const { best, poured } = glass()
    poured[0].ml = 12
    const preview = assess(best, poured, limits, 'receipt')
    const drink = buildAdvancedSpec(entry, {}, limits, best, poured, preview)
    expect(drink.engineVersion).toBe('2.1.0')
    expect(readDrinkSpec(drink)).toBe(true)
    expect(readDrinkSpec({ ...drink, engineVersion: '2.0.0' })).toBe(false)
    expect(drink.steps.join(' ')).toContain('12 mL')
    for (const ml of [0, -1, Infinity, 1.5]) {
      expect(assess(best, [{ ...poured[0], ml }, ...poured.slice(1)], limits, 'receipt').valid).toBe(false)
    }
    expect(assess(best, poured, { ...limits, excluded: ['apple'] }, 'receipt').valid).toBe(false)
  })
  it('seals only the current valid preview and confirmed flavor target', () => {
    const { best, poured, check } = glass()
    expect(() => buildAdvancedSpec(entry, {}, limits, best, poured, { ...check, totalMl: 10 })).toThrow()
    expect(() => buildAdvancedSpec(entry, { spice: 1 }, limits, best, poured, check)).toThrow()
  })
  it('rejects version, actual amounts, cooking steps, equipment and hard-constraint inconsistencies', () => {
    const { drink } = glass()
    for (const patch of [
      { schemaVersion: 4 },
      { ingredients: [...drink.ingredients].reverse() },
      { steps: ['自定义制作步骤'] },
      { equipment: ['任意工具'] },
      { ingredientConstraints: { ...limits, excluded: ['apple'] } },
      { estimatedFlavor: { ...drink.estimatedFlavor, spice: Infinity } },
      { targetFlavor: { ...drink.targetFlavor, body: 0.999 } },
      { name: '未知外部酒名' },
    ])
      expect(readDrinkSpec({ ...drink, ...patch })).toBe(false)
  })
})
