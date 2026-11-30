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
import { copy, stringName, type Language } from '../bartender/copy'
import type { StartingPoint } from '../bartender/conversation'
import { forThisCup, loadProfile, profileKey } from '../private-pantry/profile'
import { createPrivateRoom } from '../private-pantry/room'
import { createAdaptiveInstrument } from './adaptive'
import { drawStrings } from './board'
import { stringColor } from './color'
import { pantryNotes, stringNotes, tuningChange } from './tasting-notes'
import { axisNames, recommend, recommendBase, targetFlavor } from '../../engines/advanced'
import { axes, type SearchResult } from '../../domain/mixology/types'
import { createPantry } from '../mixology/pantry'
import { freshPantry, ingredientName, hasSettings, type BenchPlan } from '../mixology/plan'

export interface Tuning {
  levels: number[]
  selected: EmotionString
  tie: EmotionString
}

export function createTuner(
  enterMix: (entry: Entry, plan: BenchPlan) => void,
  requestAdult: (proceed: () => void) => void,
) {
  let tuning: Tuning = { levels: [], selected: 'spark', tie: 'spark' }
  let story = ''
  let language: Language = 'zh'
  const adaptive = createAdaptiveInstrument(render, () => ordering.indexOf(tuning.selected))
  let alcohol = false
  let ringing: { key: EmotionString; start: number } | null = null
  let frame = 0
  let mode: BenchPlan['mode'] = 'advanced'
  let temporary = freshPantry()
  let profileRevision: string | null = null
  const openPrivateRoom = createPrivateRoom(requestAdult)
  const usePrivate = node('input', '')
  usePrivate.type = 'checkbox'
  usePrivate.id = 'usePrivatePantry'
  const privateLabel = node('label', '', 'inventoryCheck')
  privateLabel.append(usePrivate, '这杯用我的酒柜与口味')
  const cabinet = node('button', '私人酒柜', 'word')
  cabinet.id = 'editPrivatePantry'
  cabinet.onclick = openPrivateRoom
  byId('openPantry').after(privateLabel,cabinet)
  usePrivate.onchange = () => { mode = 'advanced'; render() }
  function refreshProfile() {
    if (tuning.levels.length && !byId('tune').hidden) render()
  }
  window.addEventListener('pantry-updated',refreshProfile)
  window.addEventListener('storage',event=>{ if (!event.key || event.key === profileKey) refreshProfile() })
  let searchKey = ''
  let results: SearchResult = { candidates: [], issues: [] }
  let selectedRecipe = 0
  let originalIndex = -1
  let plan: BenchPlan | null = null
  const showPantry = createPantry(value => {
    temporary = value
    mode = 'advanced'
    render()
  })

  byId('openPantry').onclick = () => showPantry(temporary, alcohol)
  byId('legacyMode').onclick = () => { mode = 'legacy'; render() }
  byId('advancedMode').onclick = () => { mode = 'advanced'; render() }
  byId('candidateChoice').onchange = () => {
    change.textContent = ''
    selectedRecipe = byId('candidateChoice').selectedIndex
    render()
  }

  function entry(expression = adaptive.confirmed): Entry {
    if (adaptive.enabled) return {
      story, alcohol, key: ordering[0], ...(expression ? {adaptive: expression} : {}),
    }
    const draft = { story, alcohol, chord: [...tuning.levels], key: tuning.tie }
    return { ...draft, key: chordInfo(draft)?.main ?? tuning.tie }
  }

  const change = node('p', '', 'tuningChange')
  byId('formulaReasons').before(change)
  let relaxedDislikes = false

  const meters = Object.fromEntries(axes.map(axis => {
    const label = node('label', axisNames[axis])
    const reading = node('b', '')
    reading.setAttribute('aria-hidden', 'true')
    const meter = node('meter', '')
    meter.min = 0
    meter.max = 100
    label.append(reading, meter)
    byId('previewFlavor').append(label)
    return [axis, {meter, reading}]
  })) as Record<typeof axes[number], {meter: HTMLMeterElement; reading: HTMLElement}>

  function draw() {
    drawStrings(tuning, entry(), ringing, adaptive.enabled ? adaptive.slots : undefined, adaptive.suggestionAt(ordering.indexOf(tuning.selected)))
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
    const dynamic = adaptive.enabled
    if (dynamic) tuning.levels = adaptive.levels
    byId('tune').classList.toggle('adaptiveTuning', dynamic)
    byId('stringLetter').hidden = byId('stringDecisions').hidden = !dynamic
    byId('makeLead').hidden = dynamic
    byId('legacyMode').parentElement!.hidden = dynamic
    byId('stringHelp').textContent = dynamic
      ? adaptive.suggestionAt(ordering.indexOf(tuning.selected)) !== null
        ? '上下拨弦。短横标出 Isack 的建议，菱形是你想留在杯里的强度。'
        : '上下拨弦，调整你想留在杯里的强度。点空弦可以系上新名字。'
      : '点弦选中，上下拖动改变强弱。最响的一根作主弦。'
    let profile
    try {
      const current = loadProfile()
      profile = current.profile
      profileRevision = current.raw
    } catch {
      plan = null
      for (const id of ['tuneRecipe','tuneReason'] as const) byId(id).hidden = false
      byId('toMix').disabled = true
      byId('tuneRecipe').textContent = '酒柜安全条件无法读取'
      byId('tuneReason').textContent = '原始资料已保留。请先恢复本机酒柜。'
      byId('tuneParts').replaceChildren()
      byId('formulaNotes').hidden = byId('previewFlavor').hidden = true
      byId('stringDecisions').hidden = true
      change.textContent = ''
      return
    }
    byId('toMix').hidden = dynamic && !adaptive.confirmed
    const pantry = forThisCup(temporary,profile,usePrivate.checked)
    if (hasSettings(pantry)) mode = 'advanced'
    const softOnly = usePrivate.checked && profile.zeroOnly
    if (softOnly) alcohol = false
    byId('hard').disabled = softOnly
    byId('hard').title = softOnly ? '私人酒柜已选择只推荐无酒精饮品。' : ''
    const dislikes = usePrivate.checked ? profile.disliked : []
    const draft = entry(dynamic ? adaptive.preview : null)
    const chord = dynamic ? null : chordInfo(draft)
    const selected = tuning.selected
    const level = tuning.levels[ordering.indexOf(selected)]
    byId('soft').setAttribute('aria-pressed', String(!alcohol))
    byId('hard').setAttribute('aria-pressed', String(alcohol))
    byId('echoTune').textContent = story ? '“' + story + '”' : ''
    byId('tuneSelected').textContent = language === 'en' ? stringName(selected, language) : voices[selected].label + '弦'
    byId('tuneRange').value = String(level)
    byId('tuneRange').setAttribute(
      'aria-label',
      language === 'en' ? stringName(selected, language) + ' strength' : voices[selected].label + '弦强度',
    )
    byId('levelNumber').textContent = level + ' / 10'
    if (dynamic) {
      adaptive.paint(ordering.indexOf(selected), language)
      byId('tuneRange').setAttribute('aria-label', byId('tuneSelected').textContent + '强度')
    } else {
      for (const id of ['weaker','stronger','tuneRange'] as const) byId(id).disabled = false
    }
    const lead = chord?.main === selected
    byId('makeLead').textContent = lead ? '当前主弦' : '定为主弦'
    byId('makeLead').disabled = lead
    const advanced = mode === 'advanced'
    const restricted = hasSettings(pantry)
    const legacyButton = byId('legacyMode')
    legacyButton.disabled = restricted
    legacyButton.title = restricted ? '如要使用初赛原方，先清空口味与原料条件。' : '初赛版的六张酒方'
    byId('openPantry').textContent = restricted ? '修改口味与原料 · 已设条件' : '口味与手边原料'
    byId('advancedMode').setAttribute('aria-pressed', String(advanced))
    legacyButton.setAttribute('aria-pressed', String(!advanced))
    byId('recipeModeLabel').textContent = advanced ? 'Isack 的手写酒方 · 风味调配' : 'Isack 的手写酒方 · 初赛原方'
    byId('tuneSummary').textContent =
      chord?.summary ?? '所有弦都已静音。拨响任意一根，就能开出酒方。'
    if (dynamic) {
      byId('recipeModeLabel').textContent = adaptive.confirmed ? '已定酒方' : '随弦试配'
      byId('tuneSummary').textContent = ''
    }
    for (const id of ['recipeModeLabel','tuneRecipe','tuneSummary','tuneReason','tuneParts'] as const) {
      byId(id).hidden = dynamic && !draft.adaptive
    }
    byId('formulaNotes').hidden = true
    plan = null
    let name = '等待第一根弦'
    let reason = ''
    let parts: [string, number][] = []
    if (!draft.adaptive) change.textContent = ''
    if ((chord || draft.adaptive) && advanced) {
      const constraints = { ...pantry.constraints, adultConfirmed: alcohol }
      const key = JSON.stringify([draft.adaptive, draft.chord, draft.key, alcohol, pantry, dislikes])
      if (key !== searchKey) {
        const preferred = dislikes.length ? { ...constraints, excluded: [...new Set([...constraints.excluded, ...dislikes])] } : constraints
        results = recommend(draft, pantry.preferences, preferred)
        const relaxed = dislikes.length > 0 && !results.candidates.length
        relaxedDislikes = relaxed
        if (relaxed) results = recommend(draft, pantry.preferences, constraints)
        const original = recommendBase(draft, pantry.preferences, relaxed ? constraints : preferred).candidates[0]
        originalIndex = -1
        if (original) {
          originalIndex = results.candidates.findIndex(item => item.recipe.id === original.recipe.id &&
            JSON.stringify(item.lines) === JSON.stringify(original.lines))
          if (originalIndex < 0) originalIndex = results.candidates.push(original) - 1
        }
        searchKey = key
        selectedRecipe = 0
        change.textContent = ''
      }
      const candidate = results.candidates[selectedRecipe]
      if (candidate) {
        plan = { mode, preferences: pantry.preferences, constraints, candidate }
        name = candidate.recipe.name
        parts = candidate.lines.map(line => [ingredientName(line.ingredientId), line.ml])
        reason = candidate.explanation[0] ?? ''
        byId('formulaNotes').hidden = false
        const reasons = [
          ...(draft.adaptive ? stringNotes(draft.adaptive, alcohol, language === 'en') : []),
          ...pantryNotes(constraints, dislikes, relaxedDislikes), ...candidate.explanation.slice(1),
        ]
        byId('formulaReasons').replaceChildren(...reasons.map(text => node('li', text)))
        byId('candidateChoice').replaceChildren(...results.candidates.map((item, index) => {
          const label = index === originalIndex ? '原始基础比例 · ' + item.recipe.name : item.recipe.name
          const choice = node('option', label + ' · ' +
            item.lines.map(line => line.ml).join('/') + ' mL')
          choice.value = String(index)
          return choice
        }))
        byId('candidateChoice').selectedIndex = selectedRecipe
      } else {
        name = '这杯暂时调不成'
        reason = results.issues.join(' ') || '请调整手边原料或制作工具。'
      }
    } else if (chord) {
      const legacy = recipeData(draft)
      plan = { mode: 'legacy' }
      name = legacy.drink.name
      parts = legacy.ingredients
      reason = tunedExtras(draft, menu[draft.key]).how || menu[draft.key].reason
    }
    byId('toMix').disabled = !plan || (dynamic && !adaptive.confirmed)
    const flavor = draft.adaptive && advanced
      ? plan?.mode === 'advanced' ? plan.candidate.target : targetFlavor(draft, pantry.preferences)?.target
      : null
    const palette = byId('previewFlavor')
    palette.hidden = !flavor
    if (flavor) {
      for (const axis of axes) {
        const {meter, reading} = meters[axis]
        const value = Math.round(flavor[axis] * 100)
        reading.textContent = String(value)
        meter.value = value
        meter.textContent = String(value)
        meter.title = axisNames[axis] + ' ' + value + '/100'
      }
    }
    byId('tuneRecipe').textContent = name
    byId('tuneReason').textContent = reason
    byId('tuneParts').replaceChildren(...parts.map(([label, amount]) => {
      const line = node('div', '', 'tunePart')
      line.append(node('span', label), node('b', amount + ' mL'))
      return line
    }))
    Array.from(byId('stringKeys').children).forEach((button, i) => {
      const key = ordering[i]
      if (dynamic) {
        const string = adaptive.slots[i]
        const name = string ? (language === 'en' ? string.labelEn : string.labelZh) : '空弦'
        button.firstElementChild!.textContent = name
        button.setAttribute('title', name)
        const unplayed = string?.stance === 'possible' && tuning.levels[i] === 0
        const reading = unplayed ? (language === 'en' ? 'Try' : '待试拨') : tuning.levels[i] + '/10'
        button.lastElementChild!.textContent = string ? reading : '＋'
        button.setAttribute('aria-pressed', String(key === selected))
        button.setAttribute('aria-label', string ? name + ' ' + reading : '为空弦 ' + (i + 1) + ' 命名')
        const peg = button as HTMLElement
        peg.classList.toggle('vacant', !string)
        peg.style.setProperty('--peg-color', string ? stringColor(string.labelZh) : '#715464')
        button.classList.remove('leading')
        return
      }
      button.classList.remove('vacant')
      button.removeAttribute('title')
      const name = stringName(key, language)
      button.firstElementChild!.textContent = language === 'en'
        ? name.replace('Closeness', 'Close\u00adness').replace('Attachment', 'Attach\u00adment').replace('Curiosity', 'Curi\u00adosity')
        : name
      const share = chord?.ranked.find((v) => v.key === key)?.percent ?? 0
      button.setAttribute('aria-pressed', String(key === selected))
      button.setAttribute(
        'aria-label',
        stringName(key, language) + ' ' + share + '%',
      )
      button.lastElementChild!.textContent = share + '%'
      button.classList.toggle('leading', key === chord?.main)
    })
    draw()
  }

  function adjust(value: number) {
    const i = ordering.indexOf(tuning.selected)
    const next = Math.max(0, Math.min(10, Math.round(value)))
    if (adaptive.enabled && !adaptive.slots[i]) return
    if (next !== tuning.levels[i]) ring()
    if (adaptive.enabled) {
      if (next === tuning.levels[i]) return
      const before = plan?.mode === 'advanced' ? plan.candidate : null
      adaptive.adjust(i, next)
      if (before && plan?.mode === 'advanced') {
        change.textContent = tuningChange(byId('tuneSelected').textContent ?? '', before, plan.candidate)
      }
      return
    }
    tuning.levels[i] = next
    render()
  }

  for (const key of ordering) {
    const button = node('button', '', 'stringKey')
    button.append(node('span', voices[key].label), node('small', '0%'))
    button.onclick = () => {
      tuning.selected = key
      if (!adaptive.enabled || adaptive.slots[ordering.indexOf(key)]) ring()
      render()
      const index = ordering.indexOf(key)
      if (adaptive.enabled && !adaptive.slots[index]) adaptive.edit(index)
    }
    byId('stringKeys').append(button)
  }
  const canvas = byId('strings')
  let drag: { id: number; y: number } | null = null
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary || drag) return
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
    if (!adaptive.enabled || adaptive.slots[ordering.indexOf(tuning.selected)]) ring()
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
  byId('exploreString').onclick = () => {
    const empty = adaptive.slots.indexOf(null)
    if (empty < 0) return
    tuning.selected = ordering[empty]
    render()
    adaptive.edit(empty, true)
  }
  byId('tryString').onclick = () => {
    const string = adaptive.slots[ordering.indexOf(tuning.selected)]
    if (string?.stance !== 'possible') return
    adjust(Math.max(1, string.suggestedIntensity ?? 1))
    byId('tuneRange').focus({preventScroll:true})
  }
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
    if (!isPlanCurrent()) { render(); return }
    if (plan && (adaptive.enabled ? adaptive.confirmed : chordInfo(entry()))) enterMix(entry(), plan)
  }
  window.addEventListener('resize', () => {
    if (!byId('tune').hidden) draw()
  })

  function isPlanCurrent() {
    try { return loadProfile().raw === profileRevision } catch { return false }
  }
  return {
    openPrivateRoom,
    isPlanCurrent,
    get previewForNaming() {
      return plan?.mode === 'advanced' ? { entry: entry(adaptive.enabled ? adaptive.preview : null), plan } : null
    },
    get ready() { return !!tuning.levels.length },
    open(text: string, start: StartingPoint, locale: Language) {
      change.textContent = ''
      byId('formulaNotes').open = false
      language = locale
      byId('stringKeys').lang = locale
      if (typeof start === 'object' && 'mode' in start) {
        if (!adaptive.enabled || text !== story || start.profile || start.rejected) {
          adaptive.open(start.profile, !!start.rejected)
          tuning = {levels: adaptive.levels, selected: ordering[0], tie: ordering[0]}
        }
        mode = 'advanced'
        story = text
        alcohol = false
        byId('tuneTitle').textContent = start.profile
          ? '故事里有这些声音。这杯酒，你想留下哪几种？'
          : '如果这份感受是一根弦，你想叫它什么？'
      } else if (adaptive.enabled || start !== 'local' || story !== text || !tuning.levels.length) {
        adaptive.reset()
        const local = suggestLocal(text)
        let profile = local.emotion
        let title = locale === 'zh' ? local.line : copy.en.localTitle
        if (start === 'manual') {
          profile = {source: 'suggested', levels: ordering.map(() => 0), lead: ordering[0]}
          title = copy[locale].manualTitle
        } else if (start !== 'local') {
          profile = start
          title = copy[locale].candidateTitle
        }
        tuning = {levels: [...profile.levels], selected: profile.lead, tie: profile.lead}
        byId('tuneTitle').textContent = title
        story = text
        alcohol = false
      }
      render()
      byId('tuneTitle').focus({ preventScroll: true })
    },
    resume() {
      render()
      byId('tuneTitle').focus({ preventScroll: true })
    },
    reset() {
      adaptive.reset()
      searchKey = ''
      results = { candidates: [], issues: [] }
      plan = null
      story = ''
      tuning.levels = []
      usePrivate.checked = false
      temporary = freshPantry()
      mode = 'advanced'
      alcohol = false
    },
    redraw: draw,
  }
}
