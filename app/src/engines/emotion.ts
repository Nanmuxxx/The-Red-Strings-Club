import { ordering, type EmotionString, type Entry } from '../domain/model'
import { voices } from '../domain/catalog'

interface Theme { q: string; keys: EmotionString[] }
const themes: (Theme & { re: RegExp })[] = [
  {re:/比赛|答辩|考试|紧张|挑战|演讲|上场|勇气/,q:'散场以后，你想留下哪种感觉？',keys:['spark','rain','bright','quiet']},
  {re:/告别|道别|分手|分开|朋友|离开|想念|孤独|伤心/,q:'把这个瞬间倒进杯里，你想留住什么？',keys:['warm','quiet','fresh','rain']},
  {re:/通知|快乐|开心|高兴|录取|好消息|庆祝|兴奋/,q:'这一刻的好心情，你想怎样记住？',keys:['bright','quiet','spark','warm']},
  {re:/累|忙|压力|疲惫|焦虑|休息|烦|加班/,q:'今晚，你想让哪一种感觉多一点？',keys:['rain','fresh','quiet','spark']}
];
const regular: Theme = {q:'如果这个瞬间有味道，你想留下什么？',keys:['rain','spark','warm','bright','quiet','fresh']};

export function themeFor(story: string): Theme {
  return themes.find(theme => theme.re.test(story)) ?? regular
}
export function validLevels(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === ordering.length
    && Array.from(value).every(item => Number.isInteger(item) && item >= 0 && item <= 10)
}
export function chordInfo(entry: Pick<Entry, 'key' | 'chord'>) {
  const { chord, key: tieBreaker } = entry
  if (!validLevels(chord)) return null
  const sum = chord.reduce((total, v) => total + v, 0)
  if (!sum) return null
  const ranked = ordering.map((key, i) => {
    const level = chord[i]
    const fraction = level / sum
    return { key, level, fraction, percent: Math.floor(100 * level / sum) }
  }).filter(item => item.level > 0)

  const tie = (a: EmotionString, b: EmotionString) => Number(b === tieBreaker) - Number(a === tieBreaker)
  // Largest remainders keep the visible percentages at 100, including ties.
  const remainder = 100 - ranked.reduce((total, item) => total + item.percent, 0)
  const byRemainder = [...ranked].sort((a, b) =>
    (b.fraction * 100 - b.percent) - (a.fraction * 100 - a.percent) || tie(a.key, b.key))
  for (const item of byRemainder.slice(0, remainder)) item.percent++
  ranked.sort((a, b) => b.level - a.level || tie(a.key, b.key))
  return {
    ranked, main: ranked[0].key,
    summary: ranked.map(item => voices[item.key].label + ' ' + item.percent + '%').join(' · '),
  }
}
