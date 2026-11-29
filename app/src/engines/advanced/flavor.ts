import { axes, type Axis, type FlavorVector, type IngredientData, type MixLine,
  type TastePreferences } from '../../domain/mixology/types'
import type { Entry } from '../../domain/model'
import { mapAdaptive } from './semantic-mapper'
import { mapChord } from './matrix'

export const axisNames: Record<Axis, string> = {
  acidity: '酸度', sweetness: '甜度', bitterness: '苦度', spice: '辛香',
  freshness: '清爽度', body: '醇厚度',
}

function vector(calculate: (axis: Axis, index: number) => number): FlavorVector {
  return Object.fromEntries(axes.map((axis, index) => [axis, calculate(axis, index)])) as FlavorVector
}

const clamp = (value: number) => Math.max(0, Math.min(1, value))
const round = (value: number) => Number(value.toFixed(5))

export function targetFlavor(entry: (Pick<Entry, 'key' | 'chord' | 'adaptive'> | { adaptive: NonNullable<Entry['adaptive']> }) & { alcohol?: boolean }, preferences: TastePreferences) {
  const confirmed = entry.adaptive !== undefined ? mapAdaptive(entry.adaptive, entry.alcohol === true) : 'key' in entry && mapChord(entry)
  if (!confirmed || !preferences || typeof preferences !== 'object' || Array.isArray(preferences)) return null
  for (const [axis, value] of Object.entries(preferences)) {
    if (!axes.includes(axis as Axis) || !Number.isFinite(value) || Math.abs(value) > 1) return null
  }
  const base = vector((_, index) => round(confirmed.vector[index]))
  const target = vector(axis => round(clamp(base[axis] + 0.26 * (preferences[axis] ?? 0))))
  const changes = axes.filter(axis => target[axis] !== base[axis])
    .map(axis => `${axisNames[axis]} ${Math.round(base[axis] * 100)}→${Math.round(target[axis] * 100)}`)
  return { target, base, changes, lead: confirmed.lead }
}

/** Descriptive house estimate for chilled ready-to-pour liquids. Neither chemical analysis nor a tasting. */
export function estimateFlavor(lines: readonly MixLine[], catalog: ReadonlyMap<string, IngredientData>): FlavorVector {
  const sums = vector(() => 0)
  const squares = vector(() => 0)
  let volume = 0
  for (const line of lines) {
    const item = catalog.get(line.ingredientId)
    if (!item || !Number.isFinite(line.ml) || line.ml <= 0 || line.ml > 500) continue
    volume += line.ml
    for (const axis of axes) {
      const value = item.flavorProfile[axis]
      sums[axis] += value * line.ml
      squares[axis] += value * value * line.ml
    }
  }
  return vector(axis => {
    if (volume === 0) return 0
    const mean = sums[axis] / volume
    // A small amount of a sharp, bitter or spicy accent may still register in a full glass.
    const salient = axis === 'acidity' || axis === 'bitterness' || axis === 'spice'
    return round(clamp(salient ? 0.65 * mean + 0.35 * Math.sqrt(squares[axis] / volume) : mean))
  })
}

export function flavorDistance(target: FlavorVector, estimated: FlavorVector): number {
  return Math.sqrt(axes.reduce((sum, axis) => sum + (target[axis] - estimated[axis]) ** 2, 0) / axes.length)
}
