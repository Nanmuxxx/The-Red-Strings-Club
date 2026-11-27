// The source files are unpacked, byte for byte, from the competition build.
import idle from './scene/isack-0.png'
import breathe from './scene/isack-1.png'
import blink from './scene/isack-2.png'
import turn from './scene/isack-3.png'

export const actorFrames = [idle, breathe, blink, turn] as const

export const artSettings = {
  roomWidth: 640,
  roomHeight: 230,
  poseDurationMs: 210,
  letteringFace: 'Yellowtail',
  scoreTitle: '吧台余灯',
  scoreVolume: 0.38,
  soundCues: ['string', 'pour', 'glass'],
} as const
