import { describe, expect, it } from 'vitest'
import { COCKTAIL_MAPPING_VERSION, suggestFlavorIntent, type AdaptiveEmotionProfile } from '../../domain/adaptive'
import { buildAdaptiveSpec, readDrinkSpec } from '../../domain/mixology/spec'
import type { Entry } from '../../domain/model'
import { contrastPenalty, flavorContrasts } from './semantic-mapper'
import { ingredientById } from './catalog'
import { flavorDistance, assess, recommend, targetFlavor } from './index'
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

  it('keeps competing confirmed tastes in the actual exam-story pours', () => {
    const study = (guilt: number, envy: number, resolve: number) =>
      cup(['自责', guilt], ['羡慕', envy], ['坚持', resolve])
    const entries = [study(8,5,2), study(2,8,5), study(2,3,9)]
    const cups = entries.map(entry => recommend(entry, {}, guest).candidates[0])
    expect(cups.map(c => c.recipe.id)).toEqual(['vodka-berry-tea', 'agave-passion', 'agave-ginger'])
    expect(cups[0].target.bitterness).toBeGreaterThan(cups[1].target.bitterness)
    expect(cups[1].target.acidity).toBeGreaterThan(cups[0].target.acidity)
    expect(cups[2].target.spice).toBeGreaterThan(cups[1].target.spice)
    for (const candidate of cups) {
      expect(assess(candidate, candidate.lines, guest)).toMatchObject({valid: true, totalMl: 180})
      expect(candidate.lines.filter(l => ingredientById.get(l.ingredientId)!.alcoholic).map(l => l.ml)).toEqual([25])
    }
    const mixed = study(8,8,1)
    const sameSpirits = recommend(mixed, {}, guest).candidates[0]
    expect(sameSpirits.lines.map(l => l.ml)).toEqual([25,80,40,35])
    const estimated = assess(sameSpirits, sameSpirits.lines, guest).estimated
    const contrasts = flavorContrasts(mixed.adaptive!, true)
    expect(contrasts).toHaveLength(1)
    expect(contrasts[0]).toMatchObject({first:'bitterness', second:'acidity'})
    const deviation = sameSpirits.lines.reduce((sum,l,i) => sum + Math.abs(l.ml - sameSpirits.recipe.slots[i].ml), 0)
    expect(sameSpirits.score).toBeCloseTo(flavorDistance(sameSpirits.target, estimated) +
      contrastPenalty(sameSpirits.target, estimated, contrasts) + 0.035 * deviation / 180 + 0.001 * sameSpirits.recipe.tools.length, 10)
    expect(sameSpirits.explanation.join('')).toContain('苦度目标')
    expect(recommend({...mixed, alcohol:false}, {}, guest).candidates.every(c =>
      c.lines.every(l => !ingredientById.get(l.ingredientId)!.alcoholic))).toBe(true)
  })

  it('lets a handmade voice change the ranking while respecting pantry, limits and silent voices', () => {
    const entry = cup(['自责', 0], ['羡慕', 8], ['坚持', 7])
    const manual = entry.adaptive!.strings[2]
    manual.labelZh = '明早还想再试一次'
    manual.flavorIntent = ['spiced', 'round']
    const original = recommend(entry, {}, guest).candidates[0]
    expect(original.recipe.id).toBe('lime-rum')
    entry.adaptive!.strings[0].flavorIntent = ['fresh']
    expect(recommend(entry, {}, guest).candidates[0]).toEqual(original)
    manual.flavorIntent = ['bitter', 'round']
    const revised = recommend(entry, {}, guest).candidates[0]
    expect(revised.target.bitterness).toBeGreaterThan(original.target.bitterness)
    expect(revised.lines).not.toEqual(original.lines)
    const pantry = { ...guest, available: ['rum','lime','cola'], excluded: ['vodka'] }
    const restricted = recommend(entry, {}, pantry).candidates
    expect(restricted.length).toBeGreaterThan(0)
    expect(restricted.every(c => c.lines.every(l => pantry.available.includes(l.ingredientId)))).toBe(true)
    expect(recommend(entry, {}, {...pantry, adultConfirmed:false}).candidates).toEqual([])
    expect(recommend(entry, {}, {...pantry, excluded:['rum']}).candidates).toEqual([])
    expect(recommend(entry, {}, {...pantry, allergens:['milk']}).candidates).toEqual([])
    expect(flavorContrasts(cup(['嫉妒',3],['眼红',7]).adaptive!, true)).toEqual([])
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
