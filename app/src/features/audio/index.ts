import { artSettings } from '../../assets/registry'
import { byId, flash } from '../../app/dom'
import { ordering, type EmotionString } from '../../engines'
let roomAudio: AudioContext | null = null
function wakeRoomAudio() {
  try {
    const Engine = window.AudioContext
    if (!Engine) return
    if (!roomAudio) roomAudio = new Engine()
    if (roomAudio.state === 'suspended') roomAudio.resume().catch(() => {})
  } catch {}
}
export function foley(cue: 'glass' | 'pour') {
  if (!roomAudio || roomAudio.state !== 'running' || byId('audio').paused)
    return
  const at = roomAudio.currentTime
  if (cue === 'pour') {
    const length = 0.28,
      buffer = roomAudio.createBuffer(
        1,
        Math.round(roomAudio.sampleRate * length),
        roomAudio.sampleRate,
      ),
      data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const source = roomAudio.createBufferSource(),
      filter = roomAudio.createBiquadFilter(),
      amp = roomAudio.createGain()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(880, at)
    filter.frequency.exponentialRampToValueAtTime(1550, at + length)
    filter.Q.value = 1
    amp.gain.setValueAtTime(0.0001, at)
    amp.gain.exponentialRampToValueAtTime(0.029, at + 0.035)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length)
    source.buffer = buffer
    source.connect(filter)
    filter.connect(amp)
    amp.connect(roomAudio.destination)
    source.start(at)
    return
  }
  for (const [hz, gain] of [
    [1175, 0.03],
    [1862, 0.011],
  ]) {
    const note = roomAudio.createOscillator(),
      amp = roomAudio.createGain()
    note.type = 'sine'
    note.frequency.value = hz
    amp.gain.setValueAtTime(0.0001, at)
    amp.gain.exponentialRampToValueAtTime(gain, at + 0.005)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.24)
    note.connect(amp)
    amp.connect(roomAudio.destination)
    note.start(at)
    note.stop(at + 0.25)
  }
}

let lastPluck = 0
export function pluck(key: EmotionString) {
  const now = performance.now()
  if (
    roomAudio?.state === 'running' &&
    !byId('audio').paused &&
    now - lastPluck > 125
  ) {
    lastPluck = now
    const oscillator = roomAudio.createOscillator(),
      gain = roomAudio.createGain(),
      t = roomAudio.currentTime
    oscillator.type = 'triangle'
    oscillator.frequency.value = [
      174.61, 207.65, 233.08, 261.63, 311.13, 349.23,
    ][ordering.indexOf(key)]
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.034, t + 0.009)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38)
    oscillator.connect(gain)
    gain.connect(roomAudio.destination)
    oscillator.start(t)
    oscillator.stop(t + 0.39)
  }
}
export function initAudio() {
  const audio = byId('audio')
  audio.volume = artSettings.scoreVolume
  function musicUI() {
    const on = !audio.paused
    byId('music').setAttribute('aria-pressed', String(on))
    byId('music').setAttribute(
      'aria-label',
      (on ? '暂停' : '播放') + '原创配乐《' + artSettings.scoreTitle + '》',
    )
    byId('playGlyph').textContent = on ? 'Ⅱ' : '▷'
  }
  byId('music').onclick = async () => {
    if (audio.paused) {
      wakeRoomAudio()
      try {
        await audio.play()
        flash('留声机 · ' + artSettings.scoreTitle + ' / Counterlight')
      } catch {
        flash('点一下留声机，再试一次。')
      }
    } else audio.pause()
    musicUI()
  }
  audio.onplay = musicUI
  audio.onpause = musicUI
}
