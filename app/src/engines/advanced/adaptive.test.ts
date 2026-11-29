import { describe, expect, it } from 'vitest'
import { parseAdaptiveProfile, type AdaptiveEmotionProfile, type AdaptiveString } from '../../domain/adaptive'
import type { Entry } from '../../domain/model'
import { buildAdaptiveSpec, readDrinkSpec, validateAdaptiveSpec } from '../../domain/mixology/spec'
import { mapAdaptive } from './semantic-mapper'
import { assess, recommend, targetFlavor } from './index'

import evidence from './adaptive-evidence.json'

const story = evidence.story
const limits = { adultConfirmed: false, excluded: [], allergens: [] }

function string(id: string, labelZh: string, labelEn: string, flavorIntent: AdaptiveString['flavorIntent'], strength: number): AdaptiveString {
  return {
    id, labelZh, labelEn, flavorIntent, rationale: story,
    source: 'AI', suggestedIntensity: 5, confirmedIntensity: strength,
  }
}
function profile(): AdaptiveEmotionProfile {
  return { schemaVersion: 'adaptive-1', strings: [
    string('a', '说不出口的不甘', 'Unspoken resentment', ['tart', 'bitter'], 9),
    string('b', '独处的自在', 'Ease in solitude', ['fresh'], 1),
  ] }
}
function trace(adaptive: AdaptiveEmotionProfile) {
  const entry: Entry = { story, key: 'spark', alcohol: false, adaptive }
  const preferences = { spice: 0.25 }
  const mapped = mapAdaptive(adaptive)!
  const flavor = targetFlavor(entry, preferences)!
  const candidate = recommend(entry, preferences, limits).candidates[0]
  const poured = candidate.lines.map(line => ({ ...line }))
  poured[0].ml -= 1
  const preview = assess(candidate, poured, limits, 'receipt')
  const spec = buildAdaptiveSpec(entry, preferences, limits, candidate, poured, preview)
  return {
    confirmed: spec.confirmedEmotion, mappingVersion: spec.matrixVersion, weightsAndDirections: mapped.contributions,
    weighted: flavor.base, preferences, target: flavor.target, recipe: candidate.recipe.id, score: candidate.score,
    recipeName: spec.name, category: spec.category, constraints: spec.ingredientConstraints, estimated: spec.estimatedFlavor,
    recommended: spec.recommendedRecipe, actual: poured, totalMl: spec.totalVolumeMl, steps: spec.steps, validation: spec.validation, spec,
  }
}

describe('adaptive open strings', () => {
  it('validates count, exact fields, integer strengths, bilingual duplicates and flavor directions', () => {
    const sample = profile().strings[0]
    const ai = { ...sample, confirmedIntensity: null }
    const parse = (strings: unknown[]) => parseAdaptiveProfile({ schemaVersion: 'adaptive-1', strings }, 'suggested')
    expect(parse([ai]).strings[0]).toEqual(ai)
    for (const patch of [
      { source: 'USER' }, { suggestedIntensity: null }, { suggestedIntensity: 11 }, { suggestedIntensity: 4.5 },
      { confirmedIntensity: 5 }, { rationale: '' }, { labelZh: '长'.repeat(33) }, { labelEn: 'x'.repeat(65) },
      { id: '拖长　弦' }, { labelEn: '\u0000' }, { flavorIntent: ['mL'] }, { flavorIntent: ['balanced', 'tart'] },
      { flavorIntent: ['tart', 'tart'] }, { flavorIntent: [] }, { flavorIntent: ['fresh', 'spiced', 'round'] },
      { ingredientId: 'gin' }, { suggestedIntensity: Number.NaN }, { labelZh: '   ' },
    ]) expect(() => parse([{ ...ai, ...patch }])).toThrow()
    for (const duplicate of [{...ai, id: 'other'}, {...ai, labelZh: '自在', labelEn: 'Ease'},
      {...ai, id: 'other', labelZh: '自在', labelEn: ai.labelEn.toUpperCase()}]) expect(() => parse([ai, duplicate])).toThrow()
    expect(() => parse(Array.from({ length: 7 }, (_, i) => ({ ...ai, id: 'e'+i, labelZh: '弦'+i, labelEn: 'string'+i })))).toThrow()
    expect(() => parse([])).toThrow()
    expect(parseAdaptiveProfile({schemaVersion: 'adaptive-1',strings: []}, 'draft').strings).toEqual([])
  })

  it('accepts only confirmation, keeps zero slots silent, ignores the classic key and suggested strength', () => {
    const draft = profile()
    const entry: Entry = {key: 'spark', chord: [10,0,0,0,0,0], story, alcohol: false, adaptive: draft}
    const original = targetFlavor(entry, {})
    draft.strings.forEach(row => { row.suggestedIntensity = 0 })
    expect(targetFlavor({...entry, key:'quiet', chord: []}, {})).toEqual(original)
    draft.strings.forEach(row => { row.confirmedIntensity = null })
    expect(recommend(entry, {}, limits).candidates).toEqual([])
    draft.strings.forEach(row => { row.confirmedIntensity = 0 })
    expect(targetFlavor(entry, {})).toBeNull()
    draft.strings.pop()
    draft.strings[0].confirmedIntensity = 2
    expect(mapAdaptive(draft)!.contributions[0].weight).toBe(1)
    draft.strings.length = 0
    expect(targetFlavor(entry, {})).toBeNull()
  })

  it('preserves hard constraints, uniformly scales positive strengths, clips preferences, and rejects malformed axes', () => {
    const adaptive = profile(), entry: Entry = {key: 'rain', story, alcohol: false, adaptive}
    adaptive.strings.forEach(row => { row.confirmedIntensity = 2 })
    const equal = targetFlavor(entry, {})
    adaptive.strings.forEach(row => { row.confirmedIntensity = 7 })
    expect(targetFlavor(entry, {})).toEqual(equal)
    expect(targetFlavor(entry, { spurious: 1 } as never)).toBeNull()
    expect(targetFlavor(entry, { spice: Infinity })).toBeNull()
    adaptive.strings[0].flavorIntent = ['spiced']
    adaptive.strings[1].confirmedIntensity = 0
    expect(targetFlavor(entry, {spice: 1, body: -1})!.target.spice).toBe(1)
    expect(recommend(entry, {}, {...limits, available: []}).candidates).toEqual([])
    expect(recommend({...entry, alcohol: true}, {}, limits).candidates).toEqual([])
  })

  it('changes both target and recipe for the same story and seals actual amounts without story-derived rationale', () => {
    const inputs = profile(), first = trace(inputs)
    inputs.strings[0].confirmedIntensity = 1
    inputs.strings[1].confirmedIntensity = 9
    const second = trace(inputs)
    expect(second.target).not.toEqual(first.target)
    expect(second.recipe).not.toEqual(first.recipe)
    expect(trace(inputs)).toEqual(second)
    for (const { spec } of [first, second]) {
      expect(validateAdaptiveSpec(JSON.parse(JSON.stringify(spec)))).toBe(true)
      expect(JSON.stringify(spec)).not.toContain(story)
      expect(spec.ingredients[0].amount).toBe(spec.recommendedRecipe[0].ml - 1)
      expect(spec.schemaVersion).toBe('3.0')
      expect(readDrinkSpec({ ...spec, matrixVersion: 'adaptive-future' })).toBe(false)
      expect(readDrinkSpec({ ...spec, targetFlavor: {...spec.targetFlavor, spice: 1} })).toBe(false)
      const altered = structuredClone(spec)
      altered.confirmedEmotion.strings[0].labelZh = '另一种心情'
      expect(readDrinkSpec(altered)).toBe(false)
    }
    const {spec: firstSpec, ...firstTrace} = first, {spec: secondSpec, ...secondTrace} = second
    expect(firstSpec.id).not.toBe(secondSpec.id)
    expect([firstTrace, secondTrace]).toEqual(evidence.runs)
  })

  it('maps a new, unknown user label through explicitly chosen flavors', () => {
    const adaptive = profile()
    adaptive.strings = [{ ...adaptive.strings[0], source: 'USER', labelZh: '微光散去时的怅然',
      suggestedIntensity: null, flavorIntent: ['balanced'], rationale: '' }]
    const neutral = trace(adaptive)
    adaptive.strings[0].flavorIntent = ['round', 'sweet']
    const rich = trace(adaptive)
    expect(rich.target.body).toBeGreaterThan(neutral.target.body)
    expect(rich.target.sweetness).toBeGreaterThan(neutral.target.sweetness)
    expect(rich.spec.confirmedEmotion.strings[0]).toEqual(adaptive.strings[0])
    expect(rich.spec.id).not.toEqual(neutral.spec.id)
  })
})
