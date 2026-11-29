import { leadAdaptiveString, parseAdaptiveProfile, type AdaptiveEmotionProfile, type FlavorDirection } from '../../domain/adaptive'
import { axes, type FlavorVector } from '../../domain/mixology/types'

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

/** Only a validated confirmation reaches recipe search. Suggestion strength has no weight here. */
export function mapAdaptive(profile: AdaptiveEmotionProfile, cocktail = false) {
  let confirmed: AdaptiveEmotionProfile
  try { confirmed = parseAdaptiveProfile(profile, 'confirmed') } catch { return null }
  const total = confirmed.strings.reduce((sum, row) => sum + row.confirmedIntensity!, 0)
  const contributions = confirmed.strings.map(row => {
    const weight = row.confirmedIntensity! / total
    const direction = axes.map((_, i) => {
      const [first, finish] = row.flavorIntent
      const primary = palettes[first][i]
      if (!cocktail) return finish ? (primary + palettes[finish][i]) / 2 : primary
      // The initial taste carries more weight than the finish. Quiet strings
      // approach a balanced highball even if only one emotion is expressed.
      const taste = finish ? 0.65 * primary + 0.35 * palettes[finish][i] : primary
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
