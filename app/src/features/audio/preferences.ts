const storageKey = 'red-strings-audio-v1'
export const soundChannels = { master: '总音量', music: '留声机', rain: '窗外雨声', effects: '琴弦与酒具' } as const
export type SoundChannel = keyof typeof soundChannels
const defaults = { master: 0.55, music: 1, rain: 1, effects: 1, muted: false, enabled: true }
export type SoundPreferences = typeof defaults

export function readSoundPreferences(): SoundPreferences {
  const result = { ...defaults }
  try {
    const source = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    for (const key of Object.keys(soundChannels) as SoundChannel[]) {
      const value = source?.[key]
      if (typeof value === 'number' && Number.isFinite(value)) result[key] = Math.max(0, Math.min(1, value))
    }
    result.enabled = source?.enabled !== false
    result.muted = source?.muted === true
  } catch { /* The bar also works with unavailable or corrupted local storage. */ }
  return result
}

export function saveSoundPreferences(value: SoundPreferences) {
  try { localStorage.setItem(storageKey, JSON.stringify(value)) } catch { /* Keep the session mix. */ }
}
