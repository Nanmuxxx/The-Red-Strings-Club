import { describe, expect, it } from 'vitest'
import {
  buildDrinkSpec, chordInfo, ingredientCatalog, menu, offlineProvider, ordering,
  recipeData, suggestLocal, validateDrinkSpec, type Entry,
} from './index'

const competition: Entry = {
  story: '散场以后我还记得那一刻', key: 'spark', alcohol: false, chord: [7, 3, 0, 0, 0, 0],
}

describe('六弦与本地建议', () => {
  it('rounds all fractional percentages to exactly 100 and respects the lead on a tie', () => {
    const chord = chordInfo({ key: 'quiet', chord: [7, 7, 7, 7, 7, 7] })!
    expect(chord.main).toBe('quiet')
    expect(chord.ranked[0].percent).toBe(17)
    expect(chord.ranked.reduce((sum, v) => sum + v.percent, 0)).toBe(100)
  })
  it.each([[0, 0, 0, 0, 0, 0], [11, 1, 1, 1, 1, 1], [NaN], []])(
    'rejects silence and invalid chords (%s)', (...chord) => {
      expect(chordInfo({ key: 'rain', chord })).toBeNull()
    },
  )
  it('labels suggestions as local, leaves input alone and only returns the house question', async () => {
    const context = { text: '今晚庆祝录取' }
    const result = await offlineProvider.respond(context)
    expect(result).toEqual(suggestLocal(context.text))
    expect(result.kind).toBe('local-rules')
    expect(result.emotion).toEqual({ source: 'suggested', lead: 'bright', levels: [0, 0, 0, 7, 3, 0] })
    expect(result.line).toBe('这一刻的好心情，你想怎样记住？')
    expect(context.text).toBe('今晚庆祝录取')
    expect(suggestLocal('没有关键词').emotion.lead).toBe('rain')
  })
})

describe('初赛配方与体积', () => {
  it('reproduces the competition’s 70/30 alcohol-free example and its carbonation order', () => {
    const { ingredients, steps, how } = recipeData(competition)
    expect(ingredients).toEqual([['冷乌龙茶', 45], ['青柠汁', 10], ['姜汁汽水', 70], ['梨汁', 20]])
    expect(steps[2]).toContain('70 mL 姜汁汽水')
    expect(steps[1]).toContain('20 mL 梨汁')
    expect(how).toContain('替换同量姜汁汽水')
  })
  it.each(ordering)('supports both drink variants and every companion for %s', key => {
    for (const alcohol of [false, true]) {
      for (const companion of ordering) {
        const chord = ordering.map(k => k === key ? 7 : k === companion ? 3 : 0)
        const spec = buildDrinkSpec({ key, chord, alcohol, story: '' }, 'recommended')
        expect(validateDrinkSpec(spec)).toBe(true)
        const extrasMl = menu[key].extras.reduce((sum, [, ml]) => sum + ml, 0)
        expect(spec.totalVolumeMl).toBe(extrasMl + (alcohol ? 30 : 45))
        expect(spec.name).toBe(menu[key].name)
        expect(spec.category).toBe(alcohol ? 'cocktail' : 'zero-proof')
        expect(new Set(spec.ingredients.map(i => i.ingredientId)).size).toBe(spec.ingredients.length)
      }
    }
  })
  it('changes the base immediately when a different string becomes strongest', () => {
    const entry = { ...competition, chord: [2, 8, 0, 0, 0, 0] }
    expect(recipeData(entry).drink.name).toBe('雨停在门口')
    expect(buildDrinkSpec(entry, 'recommended').baseRecipeId).toBe('rain')
  })
  it('preserves the original combined black tea base and handles historical records without a chord', () => {
    const entry: Entry = { key: 'warm', alcohol: false, story: '旧版酒单' }
    expect(recipeData(entry).ingredients).toEqual([['冷红茶', 90], ['苹果汁', 75]])
    expect(buildDrinkSpec(entry, 'recommended').confirmedEmotion.levels).toEqual([0, 0, 10, 0, 0, 0])
  })
  it('returns independent calculations when tuning changes', () => {
    const first = recipeData(competition)
    first.ingredients[0][1] = 1
    expect(recipeData(competition).ingredients[0][1]).toBe(45)
  })
})

describe('DrinkSpec 快照边界', () => {
  it('separates the recommendation, unfinished glass, and final measured quantities', () => {
    const entry = { ...competition, amounts: [10, 2, 30, 4] }
    const recommendation = buildDrinkSpec(entry, 'recommended')
    const actual = buildDrinkSpec({ ...entry, amounts: [10, 0, 0, 0] }, 'actual')
    const final = buildDrinkSpec(entry, 'final')
    expect([recommendation.totalVolumeMl, actual.totalVolumeMl, final.totalVolumeMl]).toEqual([145, 10, 46])
    expect(final.steps.join('')).toContain('30 mL 姜汁汽水')
    expect(final.validation.status).toBe('valid')
    expect(actual.validation.status).toBe('incomplete')
    expect(validateDrinkSpec(actual)).toBe(true)
    expect(validateDrinkSpec(JSON.parse(JSON.stringify(final)))).toBe(true)
    expect(JSON.stringify(final)).not.toContain(competition.story)
    entry.amounts[0] = 1
    expect(final.ingredients[0].amount).toBe(10)
  })
  it.each([[2], [0, 10, 70, 20], [67.5, 10, 70, 20], [69, 10, 70, 20], [-1, 10, 70, 20]])(
    'refuses an incomplete or invalid final glass (%s)', (...amounts) => {
      expect(() => buildDrinkSpec({ ...competition, amounts }, 'final')).toThrow(RangeError)
    },
  )
  it('accepts the rounded half-mL bound on release', () => {
    expect(buildDrinkSpec({ ...competition, amounts: [68, 15, 105, 30] }, 'final').totalVolumeMl).toBe(218)
  })
  it('binds identity to quantities and stage, while retaining historical labels and instructions', () => {
    const final = buildDrinkSpec({ ...competition, amounts: [30, 5, 65, 15] }, 'final')
    expect(validateDrinkSpec({ ...final, id: 'copied-id' })).toBe(false)
    expect(validateDrinkSpec({ ...final, stage: 'actual' })).toBe(false)
    const snapshot = {
      ...final,
      name: '旧菜单上的名字',
      steps: ['保留当时确认的做法。'],
      ingredients: final.ingredients.map(part => ({ ...part, name: '旧菜单 · ' + part.name })),
    }
    expect(validateDrinkSpec(snapshot)).toBe(true)
  })
  it('rejects damaged snapshots or category, ingredient and total mismatches', () => {
    const spec = buildDrinkSpec(competition, 'recommended')
    expect(validateDrinkSpec(null)).toBe(false)
    expect(validateDrinkSpec({ ...spec, totalVolumeMl: 146 })).toBe(false)
    expect(validateDrinkSpec({ ...spec, schemaVersion: 'future' })).toBe(false)
    expect(validateDrinkSpec({ ...spec, category: 'cocktail' })).toBe(false)
    expect(validateDrinkSpec({ ...spec, ingredients: [{ ...spec.ingredients[0], amount: 145 }] })).toBe(false)
    expect(validateDrinkSpec({ ...spec, targetFlavor: { ...spec.targetFlavor, accentShare: Infinity } })).toBe(false)
    expect(new Set(ingredientCatalog.map(i => i.id)).size).toBe(ingredientCatalog.length)
  })
})
