import { byId, node, reduced } from '../../app/dom'
import {
  recipeData,
  chordInfo,
  menu,
  ordering,
  suggestLocal,
  tunedExtras,
  voices,
  type EmotionString,
  type Entry,
} from '../../engines'
import { pluck } from '../audio'
import { drawStrings } from './board'

export interface Tuning {
  levels: number[]
  selected: EmotionString
  tie: EmotionString
}

export function createTuner(
  enterMix: (entry: Entry) => void,
  requestAdult: (proceed: () => void) => void,
) {
  let tuning: Tuning = { levels: [], selected: 'spark', tie: 'spark' }
  let story = ''
  let alcohol = false
  let ringing: { key: EmotionString; start: number } | null = null
  let frame = 0

  function entry(): Entry {
    const draft = { story, alcohol, chord: [...tuning.levels], key: tuning.tie }
    return { ...draft, key: chordInfo(draft)?.main ?? tuning.tie }
  }

  function draw() {
    drawStrings(tuning, entry(), ringing)
  }

  function ring() {
    pluck(tuning.selected)
    if (reduced()) return
    ringing = { key: tuning.selected, start: performance.now() }
    cancelAnimationFrame(frame)
    function tick(now: number) {
      if (byId('tune').hidden || !ringing) return
      if (now - ringing.start >= 470) ringing = null
      draw()
      if (ringing) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }

  function render() {
    const draft = entry()
    const chord = chordInfo(draft)
    const selected = tuning.selected
    const level = tuning.levels[ordering.indexOf(selected)]
    byId('soft').setAttribute('aria-pressed', String(!alcohol))
    byId('hard').setAttribute('aria-pressed', String(alcohol))
    byId('echoTune').textContent = '“' + story + '”'
    byId('tuneSelected').textContent = voices[selected].label + '弦'
    byId('tuneRange').value = String(level)
    byId('tuneRange').setAttribute(
      'aria-label',
      voices[selected].label + '弦强度',
    )
    byId('levelNumber').textContent = level + ' / 10'
    const lead = chord?.main === selected
    byId('makeLead').textContent = lead ? '当前主弦' : '定为主弦'
    byId('makeLead').disabled = lead
    byId('toMix').disabled = !chord
    const preview = chord ? recipeData(draft) : null
    byId('tuneRecipe').textContent = preview?.drink.name ?? '等待第一根弦'
    byId('tuneSummary').textContent =
      chord?.summary ?? '所有弦都已静音。拨响任意一根，就能开出酒方。'
    byId('tuneReason').textContent = chord
      ? tunedExtras(draft, menu[draft.key]).how || menu[draft.key].reason
      : ''
    byId('tuneParts').replaceChildren(
      ...(preview?.ingredients ?? []).map(([name, amount]) => {
        const line = node('div', '', 'tunePart')
        line.append(node('span', name), node('b', amount + ' mL'))
        return line
      }),
    )
    Array.from(byId('stringKeys').children).forEach((button, i) => {
      const key = ordering[i]
      const share = chord?.ranked.find((v) => v.key === key)?.percent ?? 0
      button.setAttribute('aria-pressed', String(key === selected))
      button.setAttribute(
        'aria-label',
        voices[key].label + '，占比 ' + share + '%',
      )
      button.lastElementChild!.textContent = share + '%'
      button.classList.toggle('leading', key === chord?.main)
    })
    draw()
  }

  function adjust(value: number) {
    const i = ordering.indexOf(tuning.selected)
    const next = Math.max(0, Math.min(10, Math.round(value)))
    if (next !== tuning.levels[i]) ring()
    tuning.levels[i] = next
    render()
  }

  for (const key of ordering) {
    const button = node('button', '', 'stringKey')
    button.append(node('span', voices[key].label), node('small', '0%'))
    button.onclick = () => {
      tuning.selected = key
      ring()
      render()
    }
    byId('stringKeys').append(button)
  }
  const canvas = byId('strings')
  let drag: { id: number; y: number } | null = null
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return
    const box = canvas.getBoundingClientRect()
    tuning.selected =
      ordering[
        Math.max(
          0,
          Math.min(5, Math.floor(((e.clientX - box.left) * 6) / box.width)),
        )
      ]
    drag = { id: e.pointerId, y: e.clientY }
    canvas.setPointerCapture(e.pointerId)
    ring()
    render()
  }
  canvas.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.id || Math.abs(e.clientY - drag.y) < 3)
      return
    const box = canvas.getBoundingClientRect()
    const y = ((e.clientY - box.top) / box.height) * canvas.height
    adjust(((canvas.height - 31 - y) * 10) / (canvas.height - 61))
  }
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      () => {
        drag = null
      }
  byId('tuneRange').oninput = () => adjust(byId('tuneRange').valueAsNumber)
  byId('weaker').onclick = () => adjust(byId('tuneRange').valueAsNumber - 1)
  byId('stronger').onclick = () => adjust(byId('tuneRange').valueAsNumber + 1)
  byId('makeLead').onclick = () => {
    tuning.tie = tuning.selected
    tuning.levels[ordering.indexOf(tuning.tie)] = Math.max(1, ...tuning.levels)
    render()
  }
  byId('soft').onclick = () => {
    alcohol = false
    render()
  }
  byId('hard').onclick = () =>
    requestAdult(() => {
      alcohol = true
      render()
    })
  byId('toMix').onclick = () => {
    if (chordInfo(entry())) enterMix(entry())
  }
  window.addEventListener('resize', () => {
    if (!byId('tune').hidden) draw()
  })

  return {
    open(text: string) {
      if (story !== text || !tuning.levels.length) {
        const suggestion = suggestLocal(text)
        tuning = {
          levels: [...suggestion.emotion.levels],
          selected: suggestion.emotion.lead,
          tie: suggestion.emotion.lead,
        }
        byId('tuneTitle').textContent = suggestion.line
        story = text
      }
      render()
      byId('tuneTitle').focus({ preventScroll: true })
    },
    reset() {
      story = ''
      tuning.levels = []
      alcohol = false
    },
    redraw: draw,
  }
}
