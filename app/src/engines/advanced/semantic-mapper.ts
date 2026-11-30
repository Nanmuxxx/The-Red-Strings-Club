import { leadAdaptiveString, parseAdaptiveProfile, type AdaptiveEmotionProfile, type FlavorDirection } from '../../domain/adaptive'
import { axes, type Axis, type FlavorVector } from '../../domain/mixology/types'

/** House flavor palettes, in the stable axis order. A label itself never indexes this table. */
const palettes: Record<FlavorDirection, readonly [number, number, number, number, number, number]> = {
  balanced: [0.34, 0.36, 0.16, 0.10, 0.50, 0.38],
  tart:     [0.90, 0.18, 0.12, 0.08, 0.65, 0.20],
  sweet:    [0.18, 0.83, 0.07, 0.04, 0.30, 0.54],
  bitter:   [0.22, 0.14, 0.84, 0.12, 0.32, 0.52],
  spiced:   [0.28, 0.30, 0.20, 0.86, 0.35, 0.44],
  fresh:    [0.34, 0.15, 0.08, 0.04, 0.95, 0.12],
  round:    [0.12, 0.46, 0.22, 0.09, 0.16, 0.89],
}

function tasteAt(intent: FlavorDirection[], axisIndex: number, cocktail: boolean) {
  const [first, finish] = intent
  const start = palettes[first][axisIndex]
  if (!finish) return start
  const end = palettes[finish][axisIndex]
  return cocktail ? 0.65 * start + 0.35 * end : (start + end) / 2
}

/** Only a validated confirmation reaches recipe search. Suggestion strength has no weight here. */
export function mapAdaptive(profile: AdaptiveEmotionProfile, cocktail = false) {
  let confirmed: AdaptiveEmotionProfile
  try { confirmed = parseAdaptiveProfile(profile, 'confirmed') } catch { return null }
  const total = confirmed.strings.reduce((sum, row) => sum + row.confirmedIntensity!, 0)
  const contributions = confirmed.strings.map(row => {
    const weight = row.confirmedIntensity! / total
    const direction = axes.map((_, i) => {
      const taste = tasteAt(row.flavorIntent, i, cocktail)
      if (!cocktail) return taste
      return palettes.balanced[i] + (taste - palettes.balanced[i]) * row.confirmedIntensity! / 10
    })
    return { id: row.id, weight, direction: Object.fromEntries(axes.map((axis, i) => [axis, direction[i]])) as FlavorVector }
  })
  const vector = axes.map(axis => {
    const mean = contributions.reduce((sum, row) => sum + row.weight * row.direction[axis], 0)
    if (!cocktail || !['acidity', 'spice', 'bitterness'].includes(axis)) return mean
    // Keep a little of a distinctly sharp secondary note in a sweet/soft blend.
    const squared = contributions.reduce((sum, row) => sum + row.weight * row.direction[axis] ** 2, 0)
    return 0.8 * mean + 0.2 * Math.sqrt(squared)
  })
  return { vector, lead: leadAdaptiveString(confirmed)!.id, contributions }
}

// Each pair names the two taste axes on which the confirmed voices differ most.
// All strings contribute to the target, including a trace. A pair is given
// extra weight in selection as both notes rise above a tenth of the chord.
export interface FlavorContrast {
  first: Axis
  second: Axis
  weight: number
}

export function flavorContrasts(profile: AdaptiveEmotionProfile, cocktail: boolean): FlavorContrast[] {
  // Called after targetFlavor has validated this confirmed profile.
  const total = profile.strings.reduce((sum, row) => sum + row.confirmedIntensity!, 0)
  if (!total) return []
  const voices = profile.strings.filter(row => row.confirmedIntensity! / total > 0.1).map(row => ({
    strength: row.confirmedIntensity!,
    taste: axes.map((_, i) => tasteAt(row.flavorIntent, i, cocktail)),
  }))
  const pairs: FlavorContrast[] = []
  for (const [i, left] of voices.entries()) {
    for (const right of voices.slice(i + 1)) {
      const delta = left.taste.map((taste, axis) => taste - right.taste[axis])
      const high = Math.max(...delta), low = Math.min(...delta)
      const separation = Math.min(high, -low)
      if (separation <= 0) continue
      const weaker = Math.min(left.strength, right.strength)
      const balance = 2 * (weaker / total - 0.1)
      const intensity = cocktail ? weaker / 10 : 1
      pairs.push({first: axes[delta.indexOf(high)], second: axes[delta.indexOf(low)], weight: balance * intensity * separation})
    }
  }
  // Six contrasting voices still share one glass. The auxiliary penalty is bounded.
  const scale = Math.max(1, pairs.reduce((sum, pair) => sum + pair.weight, 0))
  return pairs.map(pair => ({...pair, weight: pair.weight / scale}))
}

export function contrastPenalty(target: FlavorVector, estimated: FlavorVector, pairs: FlavorContrast[]) {
  let penalty = 0
  for (const {first, second, weight} of pairs) {
    const missing = Math.max(0, target[first] - estimated[first], target[second] - estimated[second])
    penalty += weight * missing
  }
  return 0.65 * penalty
}
