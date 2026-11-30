import { makeTextures } from './textures.js'
import { playCue } from './foley.js'


/** Create one mixer per Art Lab. Call setEnabled(true) directly from a user gesture. */
export function createSound(score) {
  let context, master, rain, noise, scoreLevel, rainLevel, effectsLevel
  let mix = { master: 0.55, music: 1, rain: 1, effects: 1, muted: false }
  let enabled = false
  let authorized = false
  let pageAway = false
  let destroyed = false
  let revision = 0
  let cancelStart
  const voices = new Set()
  const pouring = new Set()
  const lastCue = new Map()
  const audible = () => enabled && !destroyed && !pageAway && !document.hidden

  function prepare() {
    context = new AudioContext({ latencyHint: 'interactive' })
    master = context.createGain()
    master.gain.value = 0
    // Glass, ice and plucked strings can briefly coincide at the bar.
    const peakControl = context.createDynamicsCompressor()
    peakControl.threshold.value = -4
    peakControl.knee.value = 4
    peakControl.ratio.value = 12
    peakControl.attack.value = 0.003
    peakControl.release.value = 0.11
    master.connect(peakControl).connect(context.destination)

    scoreLevel = context.createGain()
    scoreLevel.gain.value = 0.38
    context.createMediaElementSource(score).connect(scoreLevel).connect(master)

    const textures = makeTextures(context)
    noise = textures.noise
    rain = context.createBufferSource()
    rain.buffer = textures.rain
    rain.loop = true
    rainLevel = context.createGain()
    rainLevel.gain.value = 0.50
    rain.connect(rainLevel).connect(master)
    effectsLevel = context.createGain()
    effectsLevel.connect(master)
    rain.start()
  }

  function silence() {
    if (!context || context.state === 'closed') return
    const at = context.currentTime
    master?.gain.cancelScheduledValues(at)
    master?.gain.setValueAtTime(0, at)
    score?.pause()
    for (const voice of voices) voice.stop(at)
    voices.clear()
    pouring.clear()
    lastCue.clear()
    // Queue suspension even if resume() from an earlier click is still pending.
    void context.suspend().catch(() => {})
  }

  function setMix(value) {
    mix = { ...value }
    if (!audible() || context?.state !== 'running') return
    const now = context.currentTime
    scoreLevel.gain.setTargetAtTime(0.38 * mix.music, now, 0.016)
    rainLevel.gain.setTargetAtTime(0.50 * mix.rain, now, 0.016)
    effectsLevel.gain.setTargetAtTime(mix.effects, now, 0.016)
    master.gain.setTargetAtTime(mix.muted ? 0 : mix.master, now, 0.016)
  }

  async function apply() {
    cancelStart?.()
    cancelStart = undefined
    const token = ++revision
    if (!audible()) {
      silence()
      return false
    }
    try {
      if (!context) prepare()
      // Both privileged calls occur before the first await on the initial click.
      // Some engines leave resume() pending when a later mute wins the race.
      const interrupted = new Promise(resolve => { cancelStart = resolve })
      const started = Promise.all([context.resume(), score.play()])
      await Promise.race([started, interrupted])
      if (token !== revision || !audible()) return false
      authorized = true
      setMix(mix)
      return true
    } catch {
      if (token === revision) {
        enabled = false
        silence()
      }
      return false
    } finally {
      if (token === revision) cancelStart = undefined
    }
  }

  function setEnabled(value) {
    if (destroyed) return Promise.resolve(false)
    if (value && !authorized && navigator.userActivation?.isActive === false) {
      return Promise.resolve(false)
    }
    enabled = Boolean(value)
    return apply()
  }

  function cue(name, index = 0) {
    if (!audible() || !authorized || context?.state !== 'running' || mix.muted || !mix.master) return false
    const rainCue = name === 'rain'
    if (!(rainCue ? mix.rain : mix.effects)) return false
    if (name === 'string' && (!Number.isInteger(index) || index < 0 || index > 5)) return false
    if (voices.size >= 48) return false
    const key = name === 'string' ? name + index : name
    const at = context.currentTime
    if (at - (lastCue.get(key) ?? -Infinity) < 0.065) return false
    const played = playCue(name, index, { context, output: rainCue ? rainLevel : effectsLevel, noise, voices, pouring })
    if (played) lastCue.set(key, at)
    return played
  }

  function visibility() { void apply() }
  function pageHide() { pageAway = true; void apply() }
  function pageShow() { pageAway = false; void apply() }
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', pageHide)
  window.addEventListener('pageshow', pageShow)

  function destroy() {
    if (destroyed) return
    destroyed = true
    revision++
    cancelStart?.()
    cancelStart = undefined
    silence()
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('pagehide', pageHide)
    window.removeEventListener('pageshow', pageShow)
    rain?.stop()
    if (context) void context.close().catch(() => {})
  }

  function endPour() {
    for (const voice of pouring) voice.stop()
    pouring.clear()
  }
  return { setEnabled, setMix, cue, endPour, destroy }
}
