import { byId } from '../../app/dom'
import { painter } from '../../art'
import {
  ordering,
  voices,
  chordInfo,
  type Entry,
  type EmotionString,
} from '../../engines'
import type { AdaptiveString } from '../../domain/adaptive'
import type { Tuning } from './index'
import { stringColor } from './color'

export function drawStrings(
  tuning: Tuning,
  entry: Entry,
  ringing: { key: EmotionString; start: number } | null,
  slots?: readonly (AdaptiveString | null)[],
  suggested: number | null = null,
) {
  const cv = byId('strings'),
    small = cv.clientWidth < 470,
    w = small ? 312 : 480,
    h = small ? 156 : 176
  if (cv.width !== w || cv.height !== h) {
    cv.width = w
    cv.height = h
  }
  const c = cv.getContext('2d')!,
    { r, ln, poly } = painter(c)
  r(0, 0, w, h, '#1a141f')
  const panel = [
    [7, 11],
    [13, 5],
    [w - 14, 5],
    [w - 7, 12],
    [w - 7, h - 10],
    [w - 13, h - 5],
    [12, h - 5],
    [7, h - 11],
  ]
  poly(panel, '#492b3c')
  poly(
    panel.map(([x, y]) => [
      x < w / 2 ? x + 3 : x - 3,
      y < h / 2 ? y + 3 : y - 3,
    ]),
    '#201823',
  )
  // A shared pitch scale reads across the soundboard, with fixed bridge and tuning pins.
  for (let j = 0; j <= 5; j++) {
    const y = Math.round(30 + ((h - 61) * j) / 5)
    for (let x = 14; x < w - 14; x += 6)
      r(x, y, 2, 1, j % 5 ? '#362837' : '#533a47')
  }
  for (const x of [13, w - 17])
    for (const y of [12, h - 17]) {
      r(x, y, 5, 4, '#76525c')
      ln(x + 1, y + 2, x + 3, y + 1, '#352430')
    }
  const ch = slots ? null : chordInfo(entry)
  ordering.forEach((key, i) => {
    const x = Math.round((w * (i + 0.5)) / 6),
      v = tuning.levels[i],
      selected = tuning.selected === key,
      main = ch?.main === key,
      col = slots ? (slots[i] ? stringColor(slots[i]!.labelZh) : '#614b5a') : voices[key].color
    const y = Math.round(h - 31 - (v * (h - 61)) / 10),
      radius = 3 + Math.round(v * 0.75)
    r(x - 5, 14, 11, 3, '#674555')
    r(x - 3, 11, 7, 8, '#836773')
    r(x - 2, 12, 4, 2, '#c9a4a7')
    r(x - 1, 18, 3, h - 40, '#3b2637')
    const age =
      ringing?.key === key ? (performance.now() - ringing.start) / 470 : 1
    const bend = age < 1 ? Math.round(5 * (1 - age) * Math.sin(age * 25)) : 0
    if (bend) {
      ln(x, 18, x + bend, y, v ? col : '#614b5a')
      ln(x + bend, y, x, h - 22, v ? col : '#614b5a')
    } else r(x, 18, 1, h - 39, v ? col : '#614b5a')
    r(x - 4, h - 22, 9, 3, '#795765')
    if (v) {
      for (let d = 0; d < 2; d++) {
        let rad = radius + 4 + d * 4
        const outline = d ? '#45303e' : '#69505c'
        ln(x, y - rad, x + rad, y, outline)
        ln(x + rad, y, x, y + rad, outline)
        ln(x, y + rad, x - rad, y, outline)
        ln(x - rad, y, x, y - rad, outline)
      }
    }
    poly(
      [
        [x, y - radius],
        [x + radius, y],
        [x, y + radius + 1],
        [x - radius, y],
      ],
      v ? col : '#67505b',
    )
    r(x - 1, y - 1, 3, 3, v ? '#f0d8ce' : '#967985')
    if (selected && slots && suggested !== null) {
      const mark = Math.round(h - 31 - (suggested * (h - 61)) / 10)
      r(x - 20, mark, 7, 2, '#d8afa1')
    }
    if (selected) {
      r(x - radius - 5, y - 2, 2, 5, '#f3d4cc')
      r(x + radius + 4, y - 2, 2, 5, '#f3d4cc')
    }
    if (main) {
      r(x - 4, 3, 9, 1, '#d88798')
      r(x - 2, 4, 5, 1, '#d88798')
      r(x, 5, 1, 1, '#d88798')
    }
  })
}
