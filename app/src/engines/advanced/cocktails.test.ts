import { describe, expect, it } from 'vitest'
import { COCKTAIL_MAPPING_VERSION, suggestFlavorIntent, type AdaptiveEmotionProfile } from '../../domain/adaptive'
import { buildAdaptiveSpec, readDrinkSpec } from '../../domain/mixology/spec'
import type { Entry } from '../../domain/model'
import { assess, recommend, targetFlavor } from './index'
import archived from './archived-cocktail.fixture.json'

const guest = { adultConfirmed: true, allergens: [], excluded: [] }
function cup(...notes: Array<[string, number]>): Entry {
  const adaptive: AdaptiveEmotionProfile = { schemaVersion: 'adaptive-1', strings: notes.map(([label, intensity], i) => ({
    id: 'test-' + i, labelZh: label, labelEn: label, source: 'USER',
    suggestedIntensity: null, confirmedIntensity: intensity, rationale: '', flavorIntent: suggestFlavorIntent(label),
  })) }
  return { key: 'spark', alcohol: true, story: '', adaptive }
}

describe('adaptive house cocktails', () => {
  it('gives quiet and strong solo notes distinct targets and measurable pours', () => {
    const quiet = recommend(cup(['欢乐', 3]), {}, guest).candidates[0]
    const vivid = recommend(cup(['欢乐', 9]), {}, guest).candidates[0]
    expect(quiet.target.sweetness).toBeLessThan(vivid.target.sweetness)
    const softPour = assess(quiet, quiet.lines, guest)
    const boldPour = assess(vivid, vivid.lines, guest)
    expect(softPour.estimated.sweetness).toBeLessThan(boldPour.estimated.sweetness)
    expect(softPour.totalMl).toBe(180)
    expect(boldPour.totalMl).toBe(180)
  })

  it('changes the balance of a bittersweet pairing and preserves original or revised flavors', () => {
    const sweet = recommend(cup(['欢乐', 8], ['思念', 2]), {}, guest).candidates[0]
    const linger = recommend(cup(['欢乐', 2], ['思念', 8]), {}, guest).candidates[0]
    expect(sweet.target.sweetness).toBeGreaterThan(linger.target.sweetness)
    expect(linger.target.bitterness).toBeGreaterThan(sweet.target.bitterness)
    expect(linger.target.body).toBeGreaterThan(sweet.target.body)
    expect(sweet.recipe.id).not.toBe(linger.recipe.id)
    const own = cup(['未知的新词', 8])
    expect(own.adaptive!.strings[0].flavorIntent).toEqual(['balanced'])
    own.adaptive!.strings[0].flavorIntent = ['spiced']
    const spice = targetFlavor(own, {})!.target.spice
    own.adaptive!.strings[0].labelZh = '平静'
    expect(targetFlavor(own, {})!.target.spice).toBe(spice)
    expect(spice).toBeGreaterThan(targetFlavor(cup(['平静', 8]), {})!.target.spice)
    expect(suggestFlavorIntent('难以高兴')).toEqual(['balanced'])
  })

  it('retains the sealed mapping and measured recipe for old and new alcoholic receipts', () => {
    expect(readDrinkSpec(archived)).toBe(true)
    const entry = cup(['愤怒', 8], ['焦虑', 7])
    const best = recommend(entry, {}, guest).candidates[0]
    const assessment = assess(best, best.lines, guest)
    const spec = buildAdaptiveSpec(entry, {}, guest, best, best.lines, assessment)
    expect(spec.matrixVersion).toBe(COCKTAIL_MAPPING_VERSION)
    expect(readDrinkSpec(structuredClone(spec))).toBe(true)
    expect(readDrinkSpec({...spec, matrixVersion: archived.matrixVersion})).toBe(false)
    expect(readDrinkSpec({...spec, recipeLibraryVersion: archived.recipeLibraryVersion})).toBe(false)
    expect(assessment.totalMl).toBe(180)
    expect(best.lines.find(line => ['gin','rum','vodka','tequila'].includes(line.ingredientId))?.ml).toBe(25)
    expect(recommend(entry, {}, {...guest, adultConfirmed: false}).candidates).toHaveLength(0)
  })
})
