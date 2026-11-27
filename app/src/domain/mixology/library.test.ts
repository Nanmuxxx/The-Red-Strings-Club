import { describe, expect, it } from 'vitest'
import { ingredients, recipes, toolLabels } from './library'
import { sourceRegister } from './sources'
import { axes } from './types'

const ingredientById = new Map(ingredients.map(row => [row.id, row]))
const ingredientIds = new Set(ingredientById.keys())
const sourceIds = new Set(Object.keys(sourceRegister))

describe('versioned house data', () => {
  it('resolves every stable ID and the six house estimates of each ready-to-pour ingredient', () => {
    expect(ingredientIds.size).toBe(ingredients.length)
    const referenced = new Set(recipes.flatMap(recipe => recipe.slots.flatMap(slot => [slot.ingredientId, ...slot.substitutes])))
    expect(referenced).toEqual(ingredientIds)
    for (const row of ingredients) {
      expect(row.id).toMatch(/^[a-z]+(?:-[a-z]+)*$/)
      expect(row.unit).toBe('mL')
      expect(row.nameZh && row.nameEn && row.preparation).toBeTruthy()
      expect(Object.keys(row.flavorProfile).sort()).toEqual([...axes].sort())
      for (const rating of Object.values(row.flavorProfile)) {
        expect(Number.isFinite(rating) && rating >= 0 && rating <= 1).toBe(true)
      }
      expect(row.alcoholic).toBe(row.role === 'spirit')
      expect(row.sources.length).toBeGreaterThan(0)
      expect(row.sources.every(id => sourceIds.has(id))).toBe(true)
    }
  })

  it('requires a locally registered primary reference and an explicit method for every template', () => {
    for (const [title, link, scope] of Object.values(sourceRegister)) {
      expect(title && scope).toBeTruthy()
      expect(new URL(link).protocol).toBe('https:')
    }
    expect(new Set(recipes.map(row => row.id)).size).toBe(recipes.length)
    for (const recipe of recipes) {
      expect(recipe.sources.length).toBeGreaterThan(0)
      expect(recipe.sources.every(id => sourceIds.has(id))).toBe(true)
      expect(recipe.tools.every(tool => Object.hasOwn(toolLabels, tool))).toBe(true)
      expect(['build', 'shake', 'stir']).toContain(recipe.method)
      expect(recipe.tools.includes('shaker')).toBe(recipe.method === 'shake')
      expect(recipe.tools.includes('spoon')).toBe(recipe.method === 'stir')
      expect(recipe.slots.length).toBeGreaterThanOrEqual(2)
      expect(new Set(recipe.slots.map(slot => slot.ingredientId)).size).toBe(recipe.slots.length)
      for (const slot of recipe.slots) {
        expect(Number.isInteger(slot.ml) && slot.minMl > 0 && slot.minMl <= slot.ml && slot.ml <= slot.maxMl).toBe(true)
        expect([slot.ingredientId, ...slot.substitutes].every(id => ingredientIds.has(id))).toBe(true)
        expect(slot.substitutes).not.toContain(slot.ingredientId)
        expect(new Set(slot.substitutes).size).toBe(slot.substitutes.length)
        for (const id of [slot.ingredientId, ...slot.substitutes]) {
          const ingredient = ingredientById.get(id)!
          if (ingredient.carbonated) expect(recipe.method).toBe('build')
          if (recipe.category === 'zero-proof') expect(ingredient.alcoholic).toBe(false)
        }
      }
    }
  })

  it('indexes only actual per-slot permissions; the drinker can inspect the source of every swap', () => {
    for (const row of ingredients) {
      const slots = recipes.flatMap(recipe => recipe.slots).filter(slot => slot.ingredientId === row.id)
      expect(new Set(row.substitutions)).toEqual(new Set(slots.flatMap(slot => slot.substitutes)))
    }
  })

  it('keeps fixed alcoholic and total volumes across the adult catalog, with no spirit swaps', () => {
    for (const recipe of recipes.filter(recipe => recipe.category === 'cocktail')) {
      const spirits = recipe.slots.filter(slot => ingredientById.get(slot.ingredientId)?.alcoholic)
      expect(spirits).toHaveLength(1)
      expect(spirits[0]).toMatchObject({ ml: 25, minMl: 25, maxMl: 25, substitutes: [] })
      expect(recipe.slots.reduce((ml, slot) => ml + slot.ml, 0)).toBe(180)
      expect(recipe.slots.flatMap(slot => slot.substitutes).some(id => ingredientById.get(id)?.alcoholic)).toBe(false)
    }
  })

  it('records named ingredients of milk and plant drinks and leaves commercial mixtures label-dependent', () => {
    for (const [id, allergen] of [['milk', 'milk'], ['oat', 'oat'], ['soy', 'soy'], ['almond', 'almond'], ['coconut-water', 'coconut']]) {
      expect(ingredientById.get(id)?.allergens).toContain(allergen)
      expect(ingredientById.get(id)?.allergenStatus).toBe('label-required')
    }
    for (const id of ['ginger-ale', 'ginger-beer', 'soda', 'tonic', 'earl-grey', 'vanilla-syrup', 'cranberry']) {
      expect(ingredientById.get(id)?.allergenStatus).toBe('label-required')
    }
  })
})
