import { flavorDirectionNames, type AdaptiveEmotionProfile } from '../../domain/adaptive'
import { axes, type Candidate, type IngredientConstraints } from '../../domain/mixology/types'
import { toolLabels } from '../../domain/mixology/library'
import { axisNames } from '../../engines/advanced'
import { mapAdaptive } from '../../engines/advanced/semantic-mapper'
import { ingredientName } from '../mixology/plan'

export function stringNotes(profile: AdaptiveEmotionProfile, cocktail: boolean, english: boolean) {
  const mapped = mapAdaptive(profile, cocktail)
  if (!mapped) return []
  return mapped.contributions.map(({weight}, i) => {
    const string = profile.strings[i]
    const name = english ? string.labelEn : string.labelZh
    if (!weight) return `「${name}」已静音，本杯不计入这根弦。`
    const taste = string.flavorIntent.map(intent => flavorDirectionNames[intent]).join('、')
    return `「${name}」占本次弦强的 ${Math.round(weight * 100)}%，带入${taste}。`
  })
}

export function pantryNotes(limits: IngredientConstraints, dislikes: readonly string[], relaxed: boolean) {
  const notes: string[] = []
  if (limits.available) notes.push(`只从手边登记的 ${limits.available.length} 种原料中选取。`)
  if (limits.tools?.length) notes.push('可用工具为' + limits.tools.map(tool => toolLabels[tool] ?? tool).join('、') + '。')
  if (limits.excluded.length) notes.push('已排除' + limits.excluded.map(ingredientName).join('、') + '。')
  if (limits.allergens.length) notes.push('已筛去与所选过敏原冲突和需要核对实物标签的原料。')
  if (dislikes.length) notes.push((relaxed ? '避开所有不喜欢的原料后没有可用酒方，本次已放宽这项偏好。' : '本次筛选避开了不喜欢的原料。') + dislikes.map(ingredientName).join('、') + '。')
  return notes
}

/** Compare the two real, rounded previews on either side of one edit. */
export function tuningChange(name: string, previous: Candidate, current: Candidate) {
  const changes = axes.map(axis => ({
    axis, before: Math.round(previous.target[axis] * 100), after: Math.round(current.target[axis] * 100),
  })).filter(({before, after}) => before !== after)
    .sort((a,b) => Math.abs(b.after-b.before) - Math.abs(a.after-a.before)).slice(0,2)
  const taste = changes.length ? changes.map(row => axisNames[row.axis] + ' ' + row.before + '→' + row.after).join('、') : '六项风味仍在原刻度'
  if (previous.recipe.id !== current.recipe.id) return `拨动「${name}」后，${taste}。酒方从「${previous.recipe.name}」换到「${current.recipe.name}」。`
  const measures = current.lines.filter(line => !previous.lines.some(old => old.slotId === line.slotId &&
    old.ingredientId === line.ingredientId && old.ml === line.ml))
  const pour = measures.length ? measures.map(line => ingredientName(line.ingredientId) + ' ' + line.ml + ' mL').join('、') : '用量照旧'
  return `拨动「${name}」后，${taste}。仍选「${current.recipe.name}」，${pour}。`
}
