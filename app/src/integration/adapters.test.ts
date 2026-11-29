import { describe, expect, it } from 'vitest'
import type { Entry } from '../domain/model'
import { buildAdvancedSpec } from '../domain/mixology/spec'
import type { IngredientConstraints } from '../domain/mixology/types'
import { recommend, assess } from '../engines/advanced'
import { buildDrinkSpec } from '../engines/recipe'
import { projectArtFrame } from './art-frame'
import { readArchiveView } from './archive-view'
import { readPrivatePantry, type PrivatePantryDTO } from './private-pantry'

const entry: Entry = { key: 'bright', story: '私人练习稿', alcohol: false, chord: [1, 1, 2, 8, 0, 3] }
const limits: IngredientConstraints = { available: ['soda', 'orange'], excluded: [], allergens: [], adultConfirmed: false }
const makeCandidate = () => recommend(entry, {}, limits).candidates[0]
const pantry = (): PrivatePantryDTO => ({ protocol: 'rsc.lab.private-pantry/1', excluded: [], allergens: [], tastePreferences: {} })

describe('read-only lab frame', () => {
  it('projects a partial, reversed-order pour by slot and detaches the arrays and both flavor checkpoints', () => {
    const candidate = makeCandidate()
    const actual = candidate.lines.map(line => ({ ...line, ml: 0 })).reverse()
    actual[0].ml = 12
    const assessment = assess(candidate, actual, limits)
    const frame = projectArtFrame(candidate, assessment, actual)
    expect(frame.totalMl).toBe(12)
    expect(frame.withinRecipeLimits).toBe(false)
    expect(frame.pours.find(p => p.slotId === actual[0].slotId)?.actualMl).toBe(12)
    expect(frame.pours[0].recommendedMl).toBe(candidate.lines[0].ml)
    expect(frame.target).toEqual(candidate.target)
    expect(frame.estimated).toEqual(assessment.estimated)
    expect(frame.estimated).not.toBe(assessment.estimated)
    expect(frame.target).not.toBe(candidate.target)
    actual[0].ml = 20
    expect(frame.totalMl).toBe(12)
    expect(Object.isFrozen(frame.pours[0]) && Object.isFrozen(frame.estimated)).toBe(true)
    expect(JSON.stringify(frame)).not.toContain(entry.story)
  })

  it('rejects a different total or duplicate/missing slot before issuing the frame', () => {
    const candidate = makeCandidate()
    const assessment = assess(candidate, candidate.lines, limits)
    expect(() => projectArtFrame(candidate, { ...assessment, totalMl: 0 }, candidate.lines)).toThrow()
    expect(() => projectArtFrame(candidate, assessment, [candidate.lines[0], candidate.lines[0]])).toThrow()
    expect(() => projectArtFrame(candidate, assessment, candidate.lines.map(line => ({ ...line, slotId: 'alien' })))).toThrow()
  })
})

describe('private shelf view', () => {
  const legacyRecommendation = buildDrinkSpec(entry, 'recommended')
  const legacy = buildDrinkSpec({ ...entry, amounts: legacyRecommendation.ingredients.map(p => p.amount - 1) }, 'final')
  const candidate = makeCandidate()
  const adjusted = candidate.lines.map((line, i) => ({ ...line, ml: line.ml - (i === 0 ? 1 : 0) }))
  const advanced = buildAdvancedSpec(entry, {}, limits, candidate, adjusted, assess(candidate, adjusted, limits))
  it.each([legacy, advanced])('uses saved $schemaVersion quantities and only supplies the story to an opted-in read', drink => {
    const row = { drink, createdAt: '', id: 'private-row', story: entry.story, unusedExtension: entry.story }
    const snapshot = JSON.stringify(row)
    const response = readArchiveView(row)
    if (!response.ok) throw new Error(response.reason)
    expect(response.view.schemaVersion).toBe(drink.schemaVersion)
    expect(response.view.ingredients.map(p => p.amount)).toEqual(drink.ingredients.map(p => p.amount))
    expect(response.view.totalVolumeMl).toBe(drink.totalVolumeMl)
    expect(response.view.steps).not.toBe(drink.steps)
    expect(response.view.ingredients[0]).not.toBe(drink.ingredients[0])
    expect(Object.isFrozen(response.view.steps)).toBe(true)
    expect(JSON.stringify(response.view)).not.toContain(entry.story)
    expect(readArchiveView(row, { includeStory: true })).toMatchObject({ ok: true, view: { story: entry.story } })
    expect(snapshot).toBe(JSON.stringify(row))
  })
  it('returns typed failures for unrecognised versions, corrupt actual amounts or an unconfirmed stage', () => {
    const row = { drink: { ...advanced, schemaVersion: 'future' }, createdAt: '', id: 'invalid' }
    expect(readArchiveView(row)).toEqual({ ok: false, reason: 'unsupported-version' })
    expect(readArchiveView({ ...row, drink: { ...advanced, totalVolumeMl: 5 } })).toEqual({ ok: false, reason: 'invalid-record' })
    expect(readArchiveView({ ...row, drink: legacyRecommendation })).toEqual({ ok: false, reason: 'invalid-record' })
  })
})

describe('private pantry DTO', () => {
  it('preserves omitted versus explicitly empty lists and detaches private data', () => {
    const dto = pantry()
    const open = readPrivatePantry(dto)
    expect(open).toEqual({ ok: true, constraints: { excluded: [], allergens: [], adultConfirmed: false }, tastePreferences: {} })
    dto.available = []
    dto.tools = []
    dto.excluded = ['orange', 'orange']
    dto.tastePreferences = { acidity: 0.5 }
    const result = readPrivatePantry(dto)
    if (!result.ok) throw new Error(result.reason)
    dto.excluded.push('apple')
    dto.tastePreferences.acidity = -1
    expect(result.constraints).toEqual({ available: [], tools: [], excluded: ['orange'], allergens: [], adultConfirmed: false })
    expect(result.tastePreferences).toEqual({ acidity: 0.5 })
    expect(recommend(entry, result.tastePreferences, result.constraints).candidates).toHaveLength(0)
  })
  it('rejects age from the record and requires a live session flag for an adult recipe', () => {
    const source = pantry()
    expect(readPrivatePantry({ ...source, adultConfirmed: true })).toEqual({ ok: false, reason: 'invalid-fields' })
    for (const confirmed of [false, true]) {
      const result = readPrivatePantry(source, confirmed)
      if (!result.ok) throw new Error(result.reason)
      expect(recommend({ ...entry, alcohol: true }, result.tastePreferences, result.constraints).candidates.length > 0).toBe(confirmed)
    }
  })
  it.each([
    { available: ['unknown'] }, { excluded: ['unknown'] }, { allergens: ['unknown'] }, { tools: ['unknown'] },
    { dairyFree: true }, { tastePreferences: { salty: 1 } }, { tastePreferences: { body: NaN } },
    { tastePreferences: { spice: 1.01 } }, { protocol: 'rsc.lab.private-pantry/2' }, { available: null },
  ])('returns no constraints or recommendation when a restriction cannot be interpreted', invalid => {
    const result = readPrivatePantry({ ...pantry(), ...invalid })
    expect(result.ok).toBe(false)
    expect(result).not.toHaveProperty('constraints')
  })
})
