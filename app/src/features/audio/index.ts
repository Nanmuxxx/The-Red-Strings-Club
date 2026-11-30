import { artSettings } from '../../assets/registry'
import { byId, flash } from '../../app/dom'
import { ordering, type EmotionString } from '../../engines'
import { createSound, type Cue } from './mixer.js'
import { readSoundPreferences, saveSoundPreferences, type SoundPreferences } from './preferences'

const preferences = readSoundPreferences()
let sound: ReturnType<typeof createSound> | undefined
export function foley(cue: Exclude<Cue, 'string'>) { sound?.cue(cue) }
export function pluck(key: EmotionString) { sound?.cue('string', ordering.indexOf(key)) }
export function currentMix() { return { ...preferences } }
export function changeMix(update: Partial<SoundPreferences>) {
  const previousMute = preferences.muted
  Object.assign(preferences, update)
  saveSoundPreferences(preferences)
  sound?.setMix(preferences)
  if (preferences.muted !== previousMute) {
    void sound?.setEnabled(preferences.enabled && !preferences.muted, true)
  }
}

export function endPourSound() { sound?.endPour() }

export function initAudio() {
  const button = byId('music')
  const settings = document.querySelector<HTMLButtonElement>('#settingsMusic')!
  const title = '《' + artSettings.scoreTitle + '》'
  function musicUI() {
    const playing = sound?.isPlaying() ?? false
    const action = preferences.muted ? '取消静音并播放' : playing ? '暂停' : '播放'
    button.setAttribute('aria-pressed', String(playing))
    button.setAttribute('aria-label', action + '原创配乐' + title)
    byId('playGlyph').textContent = playing ? 'Ⅱ' : '▷'
    settings.textContent = action + title
  }

  sound = createSound(byId('audio'), musicUI)
  sound.setMix(preferences)
  let starting = false
  let sequence = 0
  button.onclick = settings.onclick = async () => {
    const ticket = ++sequence
    const enable = preferences.muted || !(starting || sound!.isPlaying())
    preferences.enabled = enable
    preferences.muted = false
    const mute = document.querySelector<HTMLInputElement>('#soundMute')
    if (mute) mute.checked = false
    saveSoundPreferences(preferences)
    sound!.setMix(preferences)
    starting = enable
    const started = await sound!.setEnabled(enable, true)
    if (ticket !== sequence) return
    starting = false
    if (enable) flash(started ? '留声机 · ' + artSettings.scoreTitle + ' / Counterlight' : '点一下留声机，再试一次。')
  }
  musicUI()
  void sound.setEnabled(preferences.enabled && !preferences.muted)
  if (import.meta.hot) import.meta.hot.dispose(() => sound?.destroy())
}
