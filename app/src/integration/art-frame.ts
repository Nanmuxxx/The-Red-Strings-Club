import type { Assessment, Candidate, FlavorVector, MixLine } from '../domain/mixology/types'

export interface ArtPour {
  readonly slotId: string
  readonly recommendedIngredientId: string
  readonly recommendedMl: number
  readonly actualIngredientId: string
  readonly actualMl: number
}
export interface ArtFrame {
  readonly protocol: 'rsc.lab.art-frame/1'
  readonly recipeId: string
  readonly recipeVersion: string
  readonly pours: readonly ArtPour[]
  readonly target: Readonly<FlavorVector>
  readonly estimated: Readonly<FlavorVector>
  readonly totalMl: number
  readonly withinRecipeLimits: boolean
}

/** Accept the candidate, live rows and assessment captured from the SAME bench
 * update. This detached view also supports a partly filled or empty glass. */
export function projectArtFrame(candidate: Candidate, assessment: Assessment, actualLines: readonly MixLine[]): ArtFrame {
  const actualBySlot = new Map(actualLines.map(line => [line.slotId, line]))
  const measured = actualLines.reduce((sum, line) => sum + line.ml, 0)
  if (actualLines.length !== candidate.lines.length || actualBySlot.size !== actualLines.length ||
      measured !== assessment.totalMl || actualLines.some(line => !Number.isFinite(line.ml) || line.ml < 0)) {
    throw new RangeError('杯中原料行与本次风味计算不一致。')
  }
  const pours = candidate.lines.map(recommended => {
    const actual = actualBySlot.get(recommended.slotId)
    if (!actual) throw new RangeError('杯中缺少这张配方的位置。')
    return Object.freeze({
      slotId: recommended.slotId, recommendedIngredientId: recommended.ingredientId, recommendedMl: recommended.ml,
      actualIngredientId: actual.ingredientId, actualMl: actual.ml,
    })
  })
  return Object.freeze({
    protocol: 'rsc.lab.art-frame/1', recipeId: candidate.recipe.id, recipeVersion: candidate.recipe.version,
    pours: Object.freeze(pours), target: Object.freeze({ ...candidate.target }),
    estimated: Object.freeze({ ...assessment.estimated }), totalMl: assessment.totalMl, withinRecipeLimits: assessment.withinRecipeLimits,
  })
}
