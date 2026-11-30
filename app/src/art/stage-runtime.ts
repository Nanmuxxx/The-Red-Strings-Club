import { createStage, type Direction, type Pose } from './stage'
import { changeMix, currentMix, foley } from '../features/audio'
import { soundChannels, type SoundChannel } from '../features/audio/preferences'
import { flash, node } from '../app/dom'
import './stage.css'

type Environment = Direction | 'classic'
const names: Record<Environment, string> = {
  heritage: '旧日酒馆 · Heritage Noir',
  rainy: '雨夜列车 · Rainy Cyberpunk',
  midnight: '灯下吧台 · Intimate Midnight',
  classic: '初版酒馆 · Classic',
}
const rows: Record<Pose, number> = { idle: 0, blink: 1, listening: 2, speaking: 3, thinking: 4, polishing: 5, serving: 6 }
let stage: Awaited<ReturnType<typeof createStage>> | undefined
let pose: Pose = 'idle'

export function setArtPose(value: Pose) {
  pose = value
  stage?.setPose(value)
  const root = document.documentElement
  root.dataset.isackPose = value
  root.style.setProperty('--isack-row', String(rows[value]))
}

export async function initStage() {
  const room = document.querySelector<HTMLElement>('#club .room')!
  const canvas = node('canvas', '')
  canvas.id = 'clubStage'
  canvas.hidden = true
  canvas.setAttribute('role', 'img')
  room.append(canvas)

  // The portrait keeps Isack in view at the instrument, workbench and receipt.
  for (const selector of ['.tuneIntro .who', '#mixTitle', '.paperbrand']) {
    const portrait = node('span', '', 'isackPortrait')
    portrait.setAttribute('aria-hidden', 'true')
    document.querySelector(selector)?.before(portrait)
  }

  const controls = node('fieldset', '')
  controls.id = 'artControls'
  controls.append(node('legend', '酒馆的灯与声'))
  const cameraLabel = node('label', '酒馆环境')
  const select = node('select', '')
  select.id = 'artDirection'
  for (const [id, name] of Object.entries(names)) select.add(new Option(name, id))
  cameraLabel.append(select)
  const levels = currentMix()
  const balance = node('div', '', 'soundBalance')
  for (const key of Object.keys(soundChannels) as SoundChannel[]) {
    const label = node('label', soundChannels[key])
    const volume = node('input', '')
    volume.type = 'range'
    volume.min = '0'
    volume.max = '100'
    volume.value = String(Math.round(levels[key] * 100))
    volume.oninput = () => changeMix({ [key]: volume.valueAsNumber / 100 })
    label.append(volume)
    balance.append(label)
  }
  const muteLabel = node('label', '')
  const mute = node('input', '')
  mute.type = 'checkbox'
  mute.id = 'soundMute'
  mute.checked = levels.muted
  mute.onchange = () => changeMix({ muted: mute.checked })
  muteLabel.append(mute, '全部静音')
  const motionLabel = node('label', '')
  const pause = node('input', '')
  pause.type = 'checkbox'
  motionLabel.append(pause, '静止画面')
  controls.append(cameraLabel, motionLabel, balance, muteLabel)
  ;(document.querySelector('#settingsArt') ?? document.querySelector('#club')!).append(controls)
  const root = document.documentElement
  const original = room.querySelector<HTMLElement>('.roomInner')!
  let current: Environment = 'classic'
  function present(env: Environment) {
    current = env
    root.dataset.environment = env
    original.querySelectorAll('img, canvas').forEach(el => el.setAttribute('aria-hidden', String(env !== 'classic')))
    canvas.hidden = env === 'classic'
    stage?.setPaused(pause.checked || canvas.hidden)
    canvas.setAttribute('aria-label', names[env] + '，银发酒保 Isack 站在吧台后')
  }
  pause.onchange = () => {
    root.classList.toggle('stillArt', pause.checked)
    stage?.setPaused(pause.checked || canvas.hidden)
  }
  let revision = 0
  const ready = createStage(canvas, 'heritage').then(value => {
    stage = value
    stage.setPose(pose)
    return stage
  })
  async function choose(env: Environment) {
    const ticket = ++revision
    if (env === 'classic') { present(env); return }
    try {
      const player = await ready
      if (ticket !== revision) return
      await player.setDirection(env)
      if (ticket !== revision) return
      present(env)
      if (env === 'rainy') foley('rain')
    } catch {
      if (ticket !== revision) return
      select.value = current
      present(current)
      flash('这组布景尚未载入，保留当前酒馆。')
    }
  }
  select.onchange = () => void choose(select.value as Environment)
  await choose('heritage')
  if (import.meta.hot) import.meta.hot.dispose(() => stage?.destroy())
}
