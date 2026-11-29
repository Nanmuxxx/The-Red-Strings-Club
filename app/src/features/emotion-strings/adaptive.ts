import { byId, node } from '../../app/dom'
import {
  flavorDirections, flavorDirectionNames, parseAdaptiveProfile,
  type AdaptiveEmotionProfile, type AdaptiveString, type FlavorDirection,
} from '../../domain/adaptive'
import type { Language } from '../bartender/copy'

type Slot = AdaptiveString | null

/** Empty positions belong to the instrument. Only named strings enter a confirmed profile. */
export function createAdaptiveInstrument(changed: () => void, selectedSlot: () => number) {
  let slots: Slot[] = Array(6).fill(null)
  let original: AdaptiveEmotionProfile | null = null
  let confirmed: AdaptiveEmotionProfile | null = null
  let enabled = false
  let editing = 0
  let intents: FlavorDirection[] = []
  const dialog = byId('stringEditor')
  const zh = byId('stringZh')
  const en = byId('stringEn')

  function invalidate() {
    confirmed = null
    changed()
  }
  function load(profile: AdaptiveEmotionProfile | null) {
    slots = Array.from({ length: 6 }, (_, index) => {
      const string = profile?.strings[index]
      return string ? structuredClone(string) : null
    })
    confirmed = null
  }
  function level(string: Slot) {
    return string?.confirmedIntensity ?? string?.suggestedIntensity ?? 0
  }
  function updateIntents() {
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
      if (value === 'balanced') intents = ['balanced']
      else if (intents.includes(value)) intents = intents.filter(item => item !== value)
      else intents = [...intents.filter(item => item !== 'balanced'), value]
      if (!intents.length) intents = ['balanced']
      updateIntents()
    }
    byId('intentKeys').append(button)
  }

  function edit(index: number) {
    editing = index
    const string = slots[index]
    zh.value = string?.labelZh ?? ''
    en.value = string && string.labelEn !== string.labelZh ? string.labelEn : ''
    intents = string ? [...string.flavorIntent] : ['balanced']
    byId('editorTitle').textContent = string ? '重写这根弦的弦签' : '为这根空弦命名'
    byId('stringError').textContent = ''
    updateIntents()
    dialog.showModal()
    zh.focus()
  }

  // A new meaning needs a fresh flavor choice. The neutral default is always visible.
  zh.oninput = () => {
    if (en.value === slots[editing]?.labelEn) en.value = ''
    intents = ['balanced']
    updateIntents()
  }
  en.oninput = () => {
    intents = ['balanced']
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
      source: 'USER', suggestedIntensity: null, confirmedIntensity: old ? level(old) : 5, rationale: '',
    }
    const strings = slots.map((item, i) => i === editing ? next : item).filter((s): s is AdaptiveString => !!s)
    try {
      parseAdaptiveProfile({schemaVersion: 'adaptive-1', strings}, 'draft')
    } catch {
      byId('stringError').textContent = '请写下有效且不重复的弦名。'
      return
    }
    slots[editing] = next
    dialog.close()
    invalidate()
  }

  byId('nameString').onclick = () => edit(selectedSlot())
  byId('removeString').onclick = () => { slots[selectedSlot()] = null; invalidate() }
  byId('rejectStrings').onclick = () => { load(null); changed() }
  byId('restoreStrings').onclick = () => { load(original); changed() }
  byId('sealStrings').onclick = () => {
    const strings = slots.filter((s): s is AdaptiveString => !!s).map(s => ({...s, confirmedIntensity: level(s)}))
    confirmed = parseAdaptiveProfile({schemaVersion:'adaptive-1', strings}, 'confirmed')
    changed()
    if (!byId('toMix').disabled) byId('toMix').focus({preventScroll:true})
    byId('tuneRecipe').scrollIntoView({block:'nearest'})
  }

  function paint(index: number, language: Language) {
    const string = slots[index]
    byId('letterByline').textContent = string?.source === 'AI' ? 'Isack 的调弦手记' : '你的调弦手记'
    const english = language === 'en'
    byId('letterName').textContent = string ? (english ? string.labelEn : string.labelZh) : '这根弦还没有名字'
    byId('letterTranslation').textContent = string && string.labelZh !== string.labelEn
      ? (english ? string.labelZh : string.labelEn) : ''
    byId('letterReason').textContent = string
      ? string.rationale || '这根弦由你命名，强度和风味都可以再调整。'
      : original ? '系上自己的弦签，或让这里留白。' : '本地手动调弦。给一种感受起个名字，再挑它的味道。'
    byId('letterFlavor').textContent = string ? [
      string.suggestedIntensity === null ? '' : '建议 ' + string.suggestedIntensity + '/10',
      '风味 · ' + string.flavorIntent.map(value => flavorDirectionNames[value]).join('、'),
    ].filter(Boolean).join('　') : ''
    byId('nameString').textContent = string ? '改弦名与风味' : '为这根空弦命名'
    byId('removeString').hidden = !string
    byId('sealStrings').disabled = !!confirmed || !slots.some(s => level(s) > 0)
    byId('sealStrings').textContent = confirmed ? '已确认这组情绪' : '确认情绪，生成酒方'
    byId('rejectStrings').disabled = !slots.some(Boolean)
    byId('restoreStrings').hidden = !original
    byId('tuneSelected').textContent = string ? (language === 'en' ? string.labelEn : string.labelZh) : '空弦'
    for (const id of ['weaker','stronger','tuneRange'] as const) byId(id).disabled = !string
  }

  return {
    get enabled() { return enabled },
    get confirmed() { return confirmed },
    get slots() { return slots },
    get levels() { return slots.map(level) },
    paint, edit,
    open(profile: AdaptiveEmotionProfile | null, rejected: boolean) {
      original = profile ? structuredClone(profile) : null
      enabled = true
      load(rejected ? null : original)
    },
    reset() {
      enabled = false
      original = null
      load(null)
      if (dialog.open) dialog.close()
      zh.value = en.value = ''
      for (const id of ['letterReason','letterName','letterFlavor','letterTranslation'] as const) byId(id).textContent = ''
    },
    adjust(index: number, value: number) {
      const string = slots[index]
      if (!string || level(string) === value) return
      string.confirmedIntensity = value
      invalidate()
    },
  }
}
