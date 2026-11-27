import { ordering, type EmotionString, type Entry } from '../../domain/model'
import { chordInfo } from '../emotion'

/** House art direction, ordered acid, sweet, bitter, spice, freshness, body. */
export const MATRIX_VERSION = 'house-strings/1.0'
const rows: Record<EmotionString, readonly number[]> = {
  spark:  [0.62, 0.39, 0.17, 0.76, 0.66, 0.28],
  rain:   [0.18, 0.27, 0.19, 0.04, 0.81, 0.21],
  warm:   [0.27, 0.63, 0.15, 0.20, 0.36, 0.69],
  bright: [0.64, 0.63, 0.08, 0.03, 0.75, 0.36],
  quiet:  [0.16, 0.38, 0.49, 0.07, 0.31, 0.73],
  fresh:  [0.56, 0.24, 0.41, 0.12, 0.87, 0.27],
}

export function mapChord(entry: Pick<Entry, 'chord' | 'key'>) {
  if (!ordering.includes(entry.key)) return null
  const levels = entry.chord ?? ordering.map(key => key === entry.key ? 10 : 0)
  const chord = chordInfo({ key: entry.key, chord: levels })
  if (!chord) return null
  const vector = Array.from({ length: 6 }, (_, axis) =>
    chord.ranked.reduce((sum, string) => sum + rows[string.key][axis] * string.fraction, 0))
  return { vector, lead: chord.main, levels: [...levels] }
}
