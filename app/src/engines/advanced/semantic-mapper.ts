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
export function mapAdaptive(profile: AdaptiveEmotionProfile) {
  let confirmed: AdaptiveEmotionProfile
  try { confirmed = parseAdaptiveProfile(profile, 'confirmed') } catch { return null }
  const total = confirmed.strings.reduce((sum, row) => sum + row.confirmedIntensity!, 0)
  const contributions = confirmed.strings.map(row => {
    const weight = row.confirmedIntensity! / total
    const direction = axes.map((_, i) => row.flavorIntent.reduce((sum, tag) => sum + palettes[tag][i], 0) / row.flavorIntent.length)
    return { id: row.id, weight, direction: Object.fromEntries(axes.map((axis, i) => [axis, direction[i]])) as FlavorVector }
  })
  const vector = axes.map(axis => contributions.reduce((sum, row) => sum + row.weight * row.direction[axis], 0))
  return { vector, lead: leadAdaptiveString(confirmed)!.id, contributions }
}
