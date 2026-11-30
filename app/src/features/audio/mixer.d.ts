import type { SoundPreferences } from './preferences'
export type Cue = 'rain' | 'door' | 'bottle' | 'glass' | 'pour' | 'ice' | 'paper' | 'string'
export function createSound(score: HTMLAudioElement): {
  setEnabled(value: boolean): Promise<boolean>
  setMix(value: SoundPreferences): void
  cue(name: Cue, stringIndex?: number): boolean
  endPour(): void
  destroy(): void
}
