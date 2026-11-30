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
  Object.assign(preferences, update)
  saveSoundPreferences(preferences)
  sound?.setMix(preferences)
}

export function endPourSound() { sound?.endPour() }

export function initAudio() {
  const score = byId('audio')
  const button = byId('music')
  sound = createSound(score)
  sound.setMix(preferences)
  let wantsSound = false
  let sequence = 0
  function musicUI() {
    const on = !score.paused
    button.setAttribute('aria-pressed', String(on))
    button.setAttribute('aria-label', (on ? '暂停' : '播放') + '原创配乐《' + artSettings.scoreTitle + '》')
    byId('playGlyph').textContent = on ? 'Ⅱ' : '▷'
  }
  button.onclick = async () => {
    const ticket = ++sequence
    wantsSound = !wantsSound
    const started = await sound!.setEnabled(wantsSound)
    if (ticket !== sequence) return
    if (wantsSound) {
      wantsSound = started
      flash(started ? '留声机 · ' + artSettings.scoreTitle + ' / Counterlight' : '点一下留声机，再试一次。')
      if (started) foley('rain')
    }
    musicUI()
  }
  score.onplay = score.onpause = musicUI
  if (import.meta.hot) import.meta.hot.dispose(() => sound?.destroy())
}
