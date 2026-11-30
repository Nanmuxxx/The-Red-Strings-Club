import { createStringExploration } from './explore'
import { byId, node } from '../../app/dom'
import {
  flavorDirections, flavorDirectionNames, parseAdaptiveProfile, suggestFlavorIntent,
  type AdaptiveEmotionProfile, type AdaptiveString, type FlavorDirection,
} from '../../domain/adaptive'
import type { Language } from '../bartender/copy'

type Slot = AdaptiveString | null

/** Empty positions belong to the instrument. Only named strings enter a confirmed profile. */
export function createAdaptiveInstrument(changed: () => void, selectedSlot: () => number) {
  let slots: Slot[] = Array(6).fill(null)
  let expressionLevels: number[] = Array(6).fill(0)
  let original: AdaptiveEmotionProfile | null = null
  let confirmed: AdaptiveEmotionProfile | null = null
  let enabled = false
  let editing = 0
  let intents: FlavorDirection[] = []
  let choseTaste = false
  const dialog = byId('stringEditor')
  const zh = byId('stringZh')
  const en = byId('stringEn')

  const feedback = byId('stringFeedback')
  let paintedSlot = -1
  const directionText = (values: FlavorDirection[]) => values.map(value => flavorDirectionNames[value]).join('、')

  function invalidate() {
    confirmed = null
    changed()
  }
  function load(profile: AdaptiveEmotionProfile | null) {
    slots = Array.from({ length: 6 }, (_, index) => {
      const string = profile?.strings[index]
      return string ? structuredClone(string) : null
    })
    expressionLevels = slots.map(row => row?.stance === 'possible' ? 0 : row?.suggestedIntensity ?? 0)
    confirmed = null
    paintedSlot = -1
  }
  function updateIntents() {
    byId('intentPreview').textContent = '这根弦将带入' + directionText(intents) + '。'
    for (const button of byId('intentKeys').querySelectorAll('button')) {
      const value = button.value as FlavorDirection
      button.setAttribute('aria-pressed', String(intents.includes(value)))
      button.disabled = intents.length === 2 && value !== 'balanced' && !intents.includes(value)
    }
  }
  for (const value of flavorDirections) {
    const button = node('button', flavorDirectionNames[value])
    button.value = value
    button.type = 'button'
    button.onclick = () => {
      choseTaste = true
      if (value === 'balanced') intents = ['balanced']
      else if (intents.includes(value)) intents = intents.filter(item => item !== value)
      else intents = [...intents.filter(item => item !== 'balanced'), value]
      if (!intents.length) intents = ['balanced']
      updateIntents()
    }
    byId('intentKeys').append(button)
  }

  const showExploration = createStringExploration(word => {
    choseTaste = false
    zh.value = word
    en.value = ''
    zh.dispatchEvent(new Event('input'))
    zh.focus()
  })

  function edit(index: number, exploring = false) {
    editing = index
    choseTaste = false
    const string = slots[index]
    zh.value = string?.labelZh ?? ''
    en.value = string && string.labelEn !== string.labelZh ? string.labelEn : ''
    intents = string ? [...string.flavorIntent] : ['balanced']
    byId('editorTitle').textContent = string ? '重写这根弦的弦签' : '为这根空弦命名'
    byId('stringError').textContent = ''
    updateIntents()
    dialog.showModal()
    showExploration(exploring)
    if (!exploring) zh.focus()
  }

  // Reflect the new meaning immediately; the guest can replace either taste on the label.
  zh.oninput = () => {
    if (en.value === slots[editing]?.labelEn) en.value = ''
    if (!choseTaste) intents = suggestFlavorIntent(zh.value.trim() || en.value.trim())
    updateIntents()
  }
  en.oninput = () => {
    // An optional translation does not replace the guest's chosen flavor.
    if (!choseTaste && !zh.value.trim()) intents = suggestFlavorIntent(en.value.trim())
    updateIntents()
  }
  byId('cancelString').onclick = () => dialog.close()
  byId('stringForm').onsubmit = event => {
    event.preventDefault()
    const old = slots[editing]
    const labelZh = zh.value.normalize('NFKC').trim()
    const labelEn = en.value.normalize('NFKC').trim() || labelZh
    if (old && old.labelZh === labelZh && old.labelEn === labelEn &&
        JSON.stringify(old.flavorIntent) === JSON.stringify(intents)) { dialog.close(); return }
    const next: AdaptiveString = {
      id: old?.id ?? crypto.randomUUID(), labelZh, labelEn, flavorIntent: [...intents],
      source: 'USER', suggestedIntensity: null, confirmedIntensity: null, rationale: '',
    }
    const strings = slots.map((item, i) => i === editing ? next : item).filter((s): s is AdaptiveString => !!s)
    try {
      parseAdaptiveProfile({schemaVersion: 'adaptive-1', strings}, 'draft')
    } catch {
      byId('stringError').textContent = '请写下有效且不重复的弦名。'
      return
    }
    slots[editing] = next
    if (!old) expressionLevels[editing] = 5
    feedback.textContent = '「' + labelZh + '」已系好，风味已记为' + directionText(next.flavorIntent) + '。'
    dialog.close()
    invalidate()
  }

  byId('nameString').onclick = () => edit(selectedSlot())
  byId('removeString').onclick = () => {
    const index = selectedSlot()
    slots[index] = null
    expressionLevels[index] = 0
    feedback.textContent = '弦签已卸下。其余琴弦保留原来的强弱。'
    invalidate()
    byId('nameString').focus({preventScroll: true})
  }
  byId('rejectStrings').onclick = () => {
    load(null)
    feedback.textContent = '六根弦都已留白。点一根空弦，从自己的感受开始。'
    changed()
    byId('nameString').focus({preventScroll: true})
  }
  byId('restoreStrings').onclick = () => {
    load(original)
    feedback.textContent = '已恢复 Isack 最初的弦名、风味和建议强度。'
    changed()
  }
  function currentExpression() {
    if (!expressionLevels.some(level => level > 0)) return null
    const strings = slots.flatMap((string, i) => {
      if (!string || (string.stance === 'possible' && expressionLevels[i] === 0)) return []
      const { stance: _stance, ...note } = string
      return [{ ...note, confirmedIntensity: expressionLevels[i] }]
    })
    return parseAdaptiveProfile({schemaVersion:'adaptive-1', strings}, 'confirmed')
  }
  byId('sealStrings').onclick = () => {
    confirmed = currentExpression()
    feedback.textContent = ''
    changed()
    if (!byId('toMix').disabled) byId('toMix').focus({preventScroll:true})
    byId('tuneRecipe').scrollIntoView({block:'nearest'})
  }

  function paint(index: number, language: Language) {
    const string = slots[index]
    const suggested = original?.strings.find(row => row.source === 'AI' && row.id === string?.id)
    const english = language === 'en'
    const label = (row: AdaptiveString) => english ? row.labelEn : row.labelZh
    if (index !== paintedSlot) {
      byId('stringDetails').open = false
      paintedSlot = index
    }
    const possible = string?.stance === 'possible'
    byId('letterByline').textContent = possible
      ? (english ? 'Another way to read the story' : '另一种可能 · 试拨弦')
      : '这杯酒的弦签'
    const tryButton = byId('tryString')
    tryButton.hidden = !possible || expressionLevels[index] > 0
    tryButton.textContent = english ? 'Try this string in my glass' : '试着把这根弦留在杯里'
    byId('letterName').textContent = string ? label(string) : '这根弦还没有名字'
    byId('letterTranslation').textContent = string && string.labelZh !== string.labelEn
      ? (english ? string.labelZh : string.labelEn) : ''
    byId('stringReadings').hidden = !string
    byId('observedReading').hidden = !suggested
    const previousName = suggested && string && label(suggested) !== label(string) ? '「' + label(suggested) + '」 ' : ''
    byId('suggestedLevel').textContent = suggested ? previousName + suggested.suggestedIntensity + ' / 10' : ''
    byId('expressionLevel').textContent = string ? expressionLevels[index] + ' / 10' : ''
    byId('stringDetails').hidden = !string
    byId('emptyHint').textContent = string || (original && feedback.textContent) ? ''
      : original ? '留白的琴弦不会参与风味调配。' : '本地手动调弦。给一种感受起个名字，再挑它的味道。'
    if (possible) byId('emptyHint').textContent = expressionLevels[index] > 0
      ? (english ? 'You chose this note. Turn it down to zero to leave it out.' : '你已选用这根试拨弦。拨回零，这杯就放下它。')
      : (english ? 'Does this fit? It stays silent until you choose it.' : '这一层也像你吗？你拨响之前，它在杯里没有分量。')
    byId('letterReason').textContent = suggested
      ? 'Isack 写下「' + label(suggested) + '」的缘由：' + suggested.rationale
      : string ? '你亲手写下了这根弦。' : ''
    byId('letterFlavor').textContent = string ? '杯里的风味 · ' + directionText(string.flavorIntent) : ''
    byId('nameString').textContent = string ? '改弦名与风味' : '为这根空弦命名'
    byId('removeString').hidden = !string
    byId('sealStrings').disabled = !!confirmed || !expressionLevels.some(value => value > 0)
    byId('sealStrings').textContent = confirmed ? '已确认这杯的表达' : '用这组弦开酒方'
    byId('exploreString').hidden = slots.every(Boolean)
    byId('rejectStrings').disabled = !slots.some(Boolean)
    byId('restoreStrings').hidden = !original
    byId('tuneSelected').textContent = string ? (language === 'en' ? string.labelEn : string.labelZh) : '空弦'
    for (const id of ['weaker','stronger','tuneRange'] as const) byId(id).disabled = !string
  }

  return {
    suggestionAt(index: number) { return original?.strings.find(row => row.id === slots[index]?.id)?.suggestedIntensity ?? null },
    get enabled() { return enabled },
    get confirmed() { return confirmed },
    get preview() { return confirmed ?? currentExpression() },
    get slots() { return slots },
    get levels() { return [...expressionLevels] },
    paint, edit,
    open(profile: AdaptiveEmotionProfile | null, rejected: boolean) {
      original = profile ? structuredClone(profile) : null
      enabled = true
      load(rejected ? null : original)
      feedback.textContent = rejected && original ? '六根弦都已留白。点一根空弦，从自己的感受开始。' : ''
    },
    reset() {
      feedback.textContent = ''
      enabled = false
      original = null
      load(null)
      if (dialog.open) dialog.close()
      zh.value = en.value = ''
      for (const id of ['letterReason','letterName','letterFlavor','letterTranslation'] as const) byId(id).textContent = ''
    },
    adjust(index: number, value: number) {
      if (!slots[index] || expressionLevels[index] === value) return
      feedback.textContent = ''
      expressionLevels[index] = value
      invalidate()
    },
  }
}
