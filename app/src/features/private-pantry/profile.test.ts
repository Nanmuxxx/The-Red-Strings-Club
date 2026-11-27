import { describe, expect, it } from 'vitest'
import { emptyProfile, forThisCup } from './profile'
import { freshPantry } from '../mixology/plan'
import { recommend } from '../../engines/advanced'
const entry = { story:'', key:'spark' as const, alcohol:false, chord:[8,1,0,0,0,0] }
describe('private inventory and the production advanced search', () => {
  it('uses inventory IDs, including an explicitly empty or depleted inventory', () => {
    const p = emptyProfile()
    p.available = ['orange','soda']
    p.tools = ['glass','measure']
    p.tastePreferences = { freshness:1 }
    const options = () => forThisCup(freshPantry(),p,true)
    let plan = options()
    const candidates = recommend(entry,plan.preferences,plan.constraints).candidates
    expect(candidates.length).toBeGreaterThan(0)
    expect(candidates.every(c=>c.lines.every(l=>p.available.includes(l.ingredientId)))).toBe(true)
    p.available = ['orange']
    plan = options()
    expect(recommend(entry,plan.preferences,plan.constraints).candidates).toHaveLength(0)
  })
  it('preserves saved hard limits when opting out or overlaying per-cup taste', () => {
    const p = emptyProfile()
    p.excluded = ['orange']
    p.allergens = ['milk']
    p.tastePreferences = { sweetness:1 }
    const once = freshPantry()
    once.preferences.sweetness = -1
    for (const use of [true,false]) {
      const options = forThisCup(once,p,use)
      expect(options.constraints.excluded).toEqual(['orange'])
      expect(options.constraints.allergens).toEqual(['milk'])
      expect(options.preferences).toEqual({ sweetness:-1 })
      for (const candidate of recommend(entry,options.preferences,options.constraints).candidates)
        expect(candidate.lines.map(x=>x.ingredientId)).not.toContain('orange')
    }
  })
})
