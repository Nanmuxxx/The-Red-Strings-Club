import { leadAdaptiveString } from '../domain/adaptive'
import type { AnyDrinkSpec } from '../domain/mixology/spec'
import { ordering, type EmotionString } from '../domain/model'
import { stringName } from '../features/bartender/copy'

/** A saved string's own two names and absolute strength, before recipe normalization. */
export function stringLabels(drink: AnyDrinkSpec) {
  if (drink.schemaVersion === '3.0') {
    return drink.confirmedEmotion.strings.map(({labelZh, labelEn, confirmedIntensity}) =>
      ({labelZh, labelEn, confirmedIntensity: confirmedIntensity!}))
  }
  return ordering.map((key, index) => ({
    labelZh: stringName(key, 'zh'), labelEn: stringName(key, 'en'),
    confirmedIntensity: drink.confirmedEmotion.levels[index],
  }))
}

export function leadLabel(drink: AnyDrinkSpec, language: 'zh' | 'en' = 'zh'): string {
  if (drink.schemaVersion !== '3.0') return stringName(drink.confirmedEmotion.lead, language)
  const string = leadAdaptiveString(drink.confirmedEmotion)
  return (language === 'zh' ? string?.labelZh : string?.labelEn) ?? (language === 'zh' ? '空弦' : 'Open string')
}

/** Select a physical stage palette only. Recipe and emotion identity never use this key. */
export function glassKey(drink: AnyDrinkSpec): EmotionString {
  if (drink.schemaVersion !== '3.0') return drink.confirmedEmotion.lead
  const lead = leadAdaptiveString(drink.confirmedEmotion)
  const slot = drink.confirmedEmotion.strings.findIndex(string => string.id === lead?.id)
  return ordering[slot] ?? ordering[0]
}
