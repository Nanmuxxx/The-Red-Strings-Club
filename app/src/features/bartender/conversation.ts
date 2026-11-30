import type { CupDedication } from '../../services/ai/narrative'
import { setArtPose } from '../../art/stage-runtime'
import { byId, node } from '../../app/dom'
import { examples, voices } from '../../domain/catalog'
import { ordering } from '../../domain/model'
import type { AdaptiveEmotionProfile } from '../../domain/adaptive'
import './string-modes.css'
import { stringColor } from '../emotion-strings/color'
import { parseAdaptiveReply, parseReply, safetyMessage, safetyReply, type BartenderReply, type BartenderRequest, type ConversationReply } from '../../services/ai/protocol'
import { copy, stringName, type Language } from './copy'
import type { MemoryContext } from '../../services/ai/memory-context'
import { extendPalette, selectedProfile, type ListeningPalette } from './listening-palette'
import { createSpeech } from './speech'

type State = 'opening' | 'consent' | 'waiting' | 'clarify' | 'suggest' | 'failed' | 'safety'
type Failure = 'failure' | 'busy' | 'timeout' | 'invalidReply' | 'unavailable'
type Mode = 'local' | 'online' | 'fallback'
export type Suggested = NonNullable<BartenderReply['suggestedEmotionProfile']>
export type AdaptiveStart = {mode: 'adaptive'; profile: AdaptiveEmotionProfile | null; rejected?: boolean}
export type StartingPoint = 'local' | 'manual' | Suggested | AdaptiveStart

const englishExamples = [
  'I walked out after the match. My hands were still shaking.',
  'I said goodbye to a friend on the platform. The train left before I did.',
  'An acceptance letter came after midnight. I read the first line three times.',
]

export function createConversation(
  startTuning: (story: string, start: StartingPoint, language: Language, summary:string, naming?: { dedication?: CupDedication }) => void,
  forgetDrink: () => void,
  readMemory: () => MemoryContext | undefined = () => undefined,
) {
  const speech = createSpeech()
  const story = byId('story')
  const exampleButtons = document.querySelectorAll<HTMLButtonElement>('[data-example]')
  const served = import.meta.env.MODE !== 'portable' && (location.protocol === 'https:' || location.protocol === 'http:')
  let state: State = 'opening'
  let mode: Mode = 'local'
  let language: Language = 'zh'
  let available = false
  let adaptiveService = false
  let supportsLayers = false
  const requestedMode = new URLSearchParams(location.search).get('strings')
  // Connection capability selects a provider, never the kind of instrument a guest opens.
  let chosenMode: 'adaptive' | 'classic' = requestedMode === 'classic' || requestedMode === 'adaptive'
    ? requestedMode : served ? 'adaptive' : 'classic'
  const adaptiveMode = () => chosenMode === 'adaptive'
  const modes = node('div', '', 'storyStringsMode')
  modes.setAttribute('role', 'group')
  const adaptiveButton = node('button', '', 'word')
  adaptiveButton.id = 'adaptiveStringsMode'
  const classicButton = node('button', '', 'word')
  classicButton.id = 'classicStringsMode'
  modes.append(adaptiveButton, classicButton)
  byId('manualTune').before(modes)
  const observations = node('p', '', 'observedFeelings')
  observations.id = 'observedFeelings'
  byId('previewTitle').before(observations)
  const addDetail = node('button', '', 'word')
  const earlierStrings = node('button', '', 'word')
  const finishListening = node('button', '', 'word')
  byId('acceptSuggestion').after(addDetail, earlierStrings, finishListening)
  const useLatest = node('button', '', 'word')
  byId('previewStrings').after(useLatest)
  let palette: ListeningPalette | null = null
  let finishNow = false
  function chooseMode(value: 'adaptive' | 'classic') {
    if (state !== 'opening') return
    chosenMode = value
    repaint()
  }
  adaptiveButton.onclick = () => chooseMode('adaptive')
  classicButton.onclick = () => chooseMode('classic')
  let consent = false
  let original = ''
  let additions: {turn:number; text:string}[] = []
  let pendingText = ''
  let history: BartenderRequest['turns'] = []
  let reply: ConversationReply | null = null
  let earlier: { reply: ConversationReply; text: string; turns: BartenderRequest['turns'] } | null = null
  const detailQuestion = () => language === 'zh'
    ? '刚才那组弦漏听了什么？可以说说当时的一个念头，或你没说出口的话。'
    : 'What did those strings miss? You can share a thought from that moment, or something you left unsaid.'
  let sentMemory: string | undefined
  let active: AbortController | null = null
  let generation = 0
  let failure: Failure = 'failure'
  let stopped = false
  const words = () => copy[language]

  function say(text: string) {
    setArtPose(state === 'waiting' ? 'thinking' : 'speaking')
    speech.say(text, words().reveal)
  }
  function localAction() {
    return state === 'opening' && !adaptiveMode() && served && story.value.trim() !== '' ? 'local' : 'manual'
  }
  function labelManualAction() {
    const w = words()
    byId('manualTune').textContent = state === 'suggest' ? w.decline : localAction() === 'local' ? w.quickLocal : w.manual
  }
  function repaint() {
    const w = words()
    const entry = state === 'opening' || state === 'clarify'
    const adaptive = adaptiveMode()
    modes.hidden = state !== 'opening'
    modes.setAttribute('aria-label', w.stringsMode)
    adaptiveButton.textContent = w.adaptive
    classicButton.textContent = w.classic
    adaptiveButton.setAttribute('aria-pressed', String(adaptive))
    classicButton.setAttribute('aria-pressed', String(!adaptive))
    byId('talk').dataset.state = state
    byId('talk').lang = language === 'zh' ? 'zh-CN' : 'en'
    byId('aiMode').dataset.mode = mode
    const localOpening = state === 'opening' && mode === 'local'
    const canConnect = available && (!adaptive || adaptiveService)
    byId('aiMode').textContent = localOpening && adaptive && !canConnect ? w.manualLocal : w.mode[mode]
    if (localOpening && canConnect) byId('aiMode').textContent += ' · ' + w.available
    if (state === 'failed' && !stopped && failure !== 'failure') byId('aiMode').textContent = w.waitingRetry
    if (state === 'waiting') {
      byId('aiMode').dataset.mode = 'online'
      byId('aiMode').textContent = w.pendingMode
    }
    byId('talkLanguage').textContent = language === 'zh' ? 'EN' : '中文'
    byId('talkLanguage').setAttribute('aria-label', language === 'zh' ? 'Switch dialogue to English' : '切换对白到中文')
    byId('talkLanguage').disabled = state === 'waiting'
    byId('storyLabel').textContent = state === 'clarify' ? w.answer : w.story
    story.placeholder = state === 'clarify' ? w.replyPlaceholder : w.placeholder
    byId('toMood').textContent = state === 'clarify' ? w.respond : w.submit
    byId('consentNote').textContent = w.disclosure
    if (state === 'consent') {
      let memory: MemoryContext | undefined
      try { memory = readMemory() } catch { /* The bar stays usable with unreadable device data. */ }
      if (memory) {
        const fields = Object.keys(memory).map(k => ({taste:'口味', habit:'习惯', history:'酒单摘要', story:'故事节选'})[k])
        byId('consentNote').textContent += language === 'zh' ? ' 本次还会附上已授权的' + fields.join('、') + '。'
          : ' This request also includes the memory fields you enabled: ' + Object.keys(memory).join(', ') + '.'
      }
    }
    byId('consentSend').textContent = w.consent
    byId('consentLocal').textContent = w.declineCloud
    const observed = state === 'suggest' && reply?.schemaVersion === '2.0' ? reply.observedEmotions : []
    observations.hidden = !observed.length
    const observationIntro = palette?.combined
      ? (language === 'zh' ? '这一轮，Isack 听到的是' : 'In the latest reading, Isack heard ') : w.observed
    observations.textContent = observed.length ? observationIntro + observed.join(language === 'zh' ? '、' : ', ') : ''
    byId('previewTitle').textContent = reply?.schemaVersion === '2.0' ? w.adaptivePreview : w.preview
    labelManualAction()
    byId('acceptSuggestion').textContent = reply?.schemaVersion === '2.0' ? w.chooseExpression : w.accept
    byId('useLocal').textContent = adaptive ? w.localStrings : w.useLocal
    byId('clearTalk').textContent = w.clear
    byId('cancelTalk').textContent = w.cancel
    byId('retryTalk').textContent = w.retry
    byId('write').hidden = !entry
    byId('storyExamples').hidden = state !== 'opening'
    byId('storyExamples').firstElementChild!.textContent = w.examplesLabel
    exampleButtons.forEach((b, i) => { b.textContent = w.examples[i] })
    byId('cloudConsent').hidden = state !== 'consent'
    byId('cancelTalk').hidden = state !== 'waiting'
    byId('retryTalk').hidden = byId('useLocal').hidden = state !== 'failed'
    byId('acceptSuggestion').hidden = byId('suggestionPreview').hidden = state !== 'suggest'
    addDetail.textContent = language === 'zh' ? '还有一层，我想补一句' : 'There’s another side to this'
    addDetail.hidden = !(state === 'suggest' && supportsLayers && reply?.schemaVersion === '2.0' && history.length < 6)
    finishListening.hidden = !(supportsLayers && adaptive && state === 'clarify' && reply?.conversationState === 'clarify')
    finishListening.textContent = language === 'zh' ? '先用已说的推荐情绪弦' : 'Suggest strings from what I’ve shared'
    earlierStrings.textContent = language === 'zh' ? '沿用刚才那组弦' : 'Use the earlier strings'
    earlierStrings.hidden = !earlier || (state !== 'clarify' && state !== 'failed')
    if (state === 'clarify' && earlier) {
      byId('toMood').textContent = language === 'zh' ? '把补充发给千问' : 'Send this detail to Qwen'
    }
    byId('manualTune').hidden = state === 'safety'
    byId('savedNav').disabled = state === 'safety'
    byId('clearTalk').hidden = state === 'opening' && !story.value && !original
    byId('count').textContent = story.value.length + ' / 180'

    const choices = byId('talkChoices')
    choices.replaceChildren()
    choices.hidden = state !== 'clarify' || !reply?.optionalChoices.length
    if (!choices.hidden && reply) {
      for (const choice of reply.optionalChoices) {
        const b = node('button', choice, 'word')
        b.onclick = () => { story.value = choice; onInput(); story.focus() }
        choices.append(b)
      }
    }
    const preview = byId('previewStrings')
    preview.replaceChildren()
    const choosing = state === 'suggest' && !!palette && (palette.combined || palette.rows.some(row => row.stance === 'possible'))
    useLatest.hidden = !choosing || !palette?.combined
    useLatest.textContent = language === 'zh' ? '只选最后一轮的建议' : 'Select only the latest suggestions'
    byId('acceptSuggestion').disabled = choosing && !palette?.selected.size
    byId('previewReason').textContent = ''
    if (state === 'suggest' && reply?.suggestedEmotionProfile) {
      const rows = reply.schemaVersion === '2.0'
        ? (palette?.rows ?? reply.suggestedEmotionProfile.strings).map(row => ({id:row.id, label: language === 'en' ? row.labelEn : row.labelZh, intensity: row.suggestedIntensity, possible: row.stance === 'possible', color: stringColor(row.labelZh)}))
        : reply.suggestedEmotionProfile.levels.map((intensity, i) => ({id:ordering[i], label: stringName(ordering[i], language), intensity, possible:false, color: voices[ordering[i]].color}))
      if (choosing && palette) byId('previewTitle').textContent = language === 'zh'
        ? '带进琴板的弦 · 已选 ' + palette.selected.size + '/6，可取消后换弦'
        : 'Strings to take to the board · ' + palette.selected.size + '/6 selected. Untick to swap.'
      rows.forEach(({id, label, intensity, possible, color}) => {
        const part = choosing ? node('label', label, 'previewString pickString') : node('span', label, 'previewString')
        if (choosing && palette) {
          const box = node('input', '')
          box.type = 'checkbox'
          box.value = id
          box.checked = palette.selected.has(id)
          box.disabled = !box.checked && palette.selected.size >= 6
          box.onchange = () => {
            if (!palette) return
            if (box.checked && palette.selected.size < 6) palette.selected.add(id)
            else palette.selected.delete(id)
            repaint()
            preview.querySelector<HTMLInputElement>('input[value="' + id + '"]')?.focus({preventScroll:true})
          }
          part.prepend(box)
        }
        part.style.setProperty('--string-color', color)
        part.append(node('b', possible ? (language === 'zh' ? '待试拨' : 'Try') : String(intensity) + '/10'))
        preview.append(part)
      })
      byId('previewReason').textContent = reply.suggestionReason
    }
  }
  function onInput() {
    labelManualAction()
    speech.finish()
    setArtPose(story.value ? 'listening' : 'idle')
    byId('count').textContent = story.value.length + ' / 180'
    byId('storyError').textContent = ''
    byId('clearTalk').hidden = state === 'opening' && !story.value && !original
  }

  // A new generation also invalidates async work in clients that ignore abort.
  function invalidate() {
    generation++
    active?.abort()
    active = null
  }
  function reset(text = '') {
    invalidate()
    state = 'opening'
    mode = 'local'
    consent = false
    stopped = false
    reply = null
    history = []
    earlier = null
    palette = null
    finishNow = false
    sentMemory = undefined
    original = pendingText = ''
    additions = []
    story.value = text
    byId('storyError').textContent = ''
    say(words().hello)
    repaint()
  }
  function receive(value: ConversationReply) {
    reply = value
    state = value.conversationState
    finishNow = false
    if (state === 'safety') palette = null
    if (state !== 'clarify') earlier = null
    // Historical samples sometimes include a question in dialogue as well as
    // in the dedicated field. Only ask while an answer can be entered.
    const observation = value.dialogue.match(/[^。！？.!?]+[。！？.!?]*|[。！？.!?]+/gu)
      ?.filter(sentence => !/[?？]/u.test(sentence)).join('').trim()
    if (state === 'clarify') {
      history.push({role: 'user', text: pendingText})
      const answer = [observation, value.clarificationQuestion].filter(Boolean).join(' ')
      history.push({role: 'isack', text: answer})
      pendingText = ''
      story.value = ''
      say(answer)
    } else {
      say(state === 'suggest' ? observation || value.suggestionReason : value.dialogue)
    }
    repaint()
    byId('speech').focus({preventScroll: true})
  }
  function detectRisk(text: string) {
    const safe = safetyReply(text, language)
    if (!safe) return false
    invalidate()
    mode = 'local'
    consent = false
    receive(safe)
    return true
  }
  function tune(start: StartingPoint) {
    if (state === 'safety' || detectRisk(story.value) || detectRisk(pendingText)) return
    const openingText = state === 'opening' ? story.value.trim() : original
    const text = [openingText, ...additions.map(part => part.text)].join('\n\n')
    const summary = !sentMemory && consent && mode === 'online' && reply?.conversationState === 'suggest' ? reply.storySummary : ''
    const accepted = typeof start === 'object' && ('mode' in start ? !!start.profile : start.source === 'suggested')
    const naming = accepted && consent && mode === 'online' && reply?.conversationState === 'suggest'
      ? { dedication: sentMemory ? undefined : reply.cupDedication } : undefined
    reset(openingText)
    startTuning(text, start, language, summary, naming)
    setArtPose('listening')
  }
  function localStart(classic: 'local' | 'manual'): StartingPoint {
    if (!adaptiveMode()) return classic
    if (reply?.schemaVersion === '2.0' && reply.suggestedEmotionProfile)
      return {mode: 'adaptive', profile: palette?.selected.size ? selectedProfile(palette) : reply.suggestedEmotionProfile, rejected: true}
    return {mode: 'adaptive', profile: null}
  }
  async function checkService() {
    if (!served) return false
    const response = await fetch((import.meta.env.VITE_BARTENDER_API_ORIGIN || '') + '/api/bartender/status', {
      signal: AbortSignal.timeout(8000), cache: 'no-store', credentials: 'omit',
    })
    if (!response.ok) {
      if (response.status === 404 || response.status === 405) return false
      throw new Error('status')
    }
    if (!response.headers.get('Content-Type')?.includes('application/json')) return false
    const status = await response.json()
    supportsLayers = response.headers.get('X-Bartender-Layers') === '1'
    adaptiveService = response.headers.get('X-Bartender-Strings') === 'adaptive-1' || status?.adaptive === true
    return status?.available === true && status?.provider === 'qwen'
  }
  // No story or identifiers travel in this capability probe.
  const probeService = () => checkService().then(value => { available = value; repaint(); return value })
    .catch(() => null)

  let probe = probeService()

  function fail(reason: Failure = 'failure') {
    failure = reason
    state = 'failed'
    mode = 'fallback'
    say(words()[failure])
    repaint()
    byId('retryTalk').focus({preventScroll:true})
  }
  async function send() {
    if (state === 'waiting' || !consent || !pendingText) return
    invalidate()
    const ticket = generation
    const controller = new AbortController()
    active = controller
    state = 'waiting'
    stopped = false
    say(words().waiting)
    repaint()
    byId('cancelTalk').focus({preventScroll:true})
    const slowReply = window.setTimeout(() => {
      if (generation === ticket && state === 'waiting') say(words().stillWaiting)
    }, 5000)
    const deadline = window.setTimeout(() => controller.abort(), 45000)
    let failureReason: Failure = 'failure'
    try {
      const memory = readMemory()
      const snapshot = JSON.stringify(memory)
      // A previous reply can echo a forgotten memory. Restart the transcript after a change.
      if (history.length && sentMemory !== snapshot) {
        reset()
        return
      }
      sentMemory = snapshot
      const body: BartenderRequest = {
        schemaVersion: adaptiveMode() ? '2.0' : memory ? '1.1' : '1.0', ...(memory ? { memory } : {}), requestId: crypto.randomUUID(), consent: true, language,
        turns: [...history, { role: 'user', text: pendingText }],
      }
      const response = await fetch((import.meta.env.VITE_BARTENDER_API_ORIGIN || '') + '/api/bartender', {
        method: 'POST', headers: {'Content-Type':'application/json', Accept:adaptiveMode() && supportsLayers ? 'application/json; cup-title=1; layers=1' + (finishNow ? '; finish=1' : '') : 'application/json; cup-title=1'},
        body: JSON.stringify(body), signal: controller.signal, credentials: 'omit',
        cache: 'no-store', redirect: 'error',
      })
      if (!response.ok) {
        const problem = await response.json().catch(() => null)
        if (generation !== ticket) return
        const code = problem?.error?.code
        if (response.status === 429) fail('busy')
        else if (response.status === 504) fail('timeout')
        else if (code === 'invalid_output') fail('invalidReply')
        else fail('unavailable')
        return
      }
      failureReason = 'invalidReply'
      const raw: unknown = await response.json()
      const validated = body.schemaVersion === '2.0' ? parseAdaptiveReply(raw) : parseReply(raw)
      if (generation !== ticket) return
      if (controller.signal.aborted) { fail('timeout'); return }
      const source = response.headers.get('X-Bartender-Source')
      if (source !== 'qwen' && !(source === 'local-safety' && validated.conversationState === 'safety')) throw new Error('source')
      if (validated.conversationState === 'clarify' && (finishNow || body.turns.length >= (supportsLayers && adaptiveMode() ? 5 : 7))) throw new Error('turn limit')
      mode = source === 'qwen' ? 'online' : 'local'
      if (supportsLayers && validated.schemaVersion === '2.0' && validated.suggestedEmotionProfile)
        palette = extendPalette(earlier ? palette : null, validated.suggestedEmotionProfile)
      receive(validated.conversationState === 'safety' ? safetyMessage(language) : validated)
    } catch {
      if (generation === ticket) fail(controller.signal.aborted ? 'timeout' : failureReason)
    } finally {
      clearTimeout(slowReply)
      clearTimeout(deadline)
      if (generation === ticket) active = null
    }
  }
  async function begin() {
    if (state !== 'opening' && state !== 'clarify') return
    const input = story.value.trim()
    if (!input) {
      byId('storyError').textContent = words().inputError
      story.focus()
      return
    }
    if (detectRisk(input)) return
    pendingText = input
    if (state === 'clarify') {
      // Returning to the previous reading changes the strings, not what the guest said.
      if (!additions.some(part => part.turn === history.length && part.text === input))
        additions.push({turn:history.length, text:input})
      void send()
      return
    }
    original = input
    const ticket = ++generation
    let status = await probe
    // A background check can fail on a cold connection, before the guest starts writing.
    if (status === null && ticket === generation && state === 'opening') {
      probe = probeService()
      status = await probe
    }
    if (ticket !== generation || state !== 'opening' || story.value.trim() !== input) return
    if (status === null) { fail(); return }
    if (!status || (adaptiveMode() && !adaptiveService)) { tune(localStart('local')); return }
    state = 'consent'
    say(words().consentLine)
    repaint()
    byId('consentSend').focus({preventScroll: true})
  }
  byId('consentSend').onclick = () => {
    if (state !== 'consent') return
    consent = true
    void send()
  }
  byId('consentLocal').onclick = byId('useLocal').onclick = () => tune(localStart('local'))
  byId('cancelTalk').onclick = () => {
    invalidate()
    stopped = true
    state = 'failed'
    say(words().stopped)
    repaint()
    byId('retryTalk').focus({preventScroll: true})
  }
  byId('retryTalk').onclick = () => {
    if (state !== 'failed') return
    if (consent) { void send(); return }
    const text = original
    reset(text)
    probe = probeService()
    void begin()
  }
  byId('toMood').onclick = () => void begin()
  byId('manualTune').onclick = () => tune(localStart(localAction()))
  addDetail.onclick = () => {
    if (state !== 'suggest' || addDetail.hidden || reply?.schemaVersion !== '2.0' || !reply.suggestedEmotionProfile) return
    earlier = { reply, text: pendingText, turns: [...history] }
    const names = (palette ? selectedProfile(palette) : reply.suggestedEmotionProfile).strings.map(row => language === 'zh' ? row.labelZh : row.labelEn)
    const recap = names.join(language === 'zh' ? '、' : ', ')
    history.push({role:'user', text:pendingText}, {role:'isack', text:recap + ' — ' + detailQuestion()})
    state = 'clarify'
    story.value = pendingText = ''
    say(detailQuestion())
    repaint()
    story.focus()
  }
  earlierStrings.onclick = () => {
    if (!earlier || earlierStrings.hidden) return
    history = earlier.turns
    pendingText = earlier.text
    story.value = pendingText
    byId('storyError').textContent = ''
    mode = 'online'
    receive(earlier.reply)
  }
  useLatest.onclick = () => {
    if (!palette || useLatest.hidden) return
    palette.selected = new Set(palette.latest)
    repaint()
  }
  finishListening.onclick = () => {
    if (finishListening.hidden || state !== 'clarify') return
    // An unanswered draft stays on the device when the guest skips a question.
    if (detectRisk(story.value)) return
    pendingText = finishListening.textContent
    finishNow = true
    void send()
  }
  byId('acceptSuggestion').onclick = () => {
    if (state !== 'suggest' || !reply?.suggestedEmotionProfile) return
    tune(reply.schemaVersion === '2.0' ? {mode: 'adaptive', profile: palette ? selectedProfile(palette) : reply.suggestedEmotionProfile} : reply.suggestedEmotionProfile)
  }
  byId('clearTalk').onclick = () => {
    reset()
    forgetDrink()
    story.focus({preventScroll:true})
  }
  story.oninput = onInput
  byId('talkLanguage').onclick = () => {
    language = language === 'zh' ? 'en' : 'zh'
    repaint()
    if (state === 'opening') say(words().hello)
    else if (state === 'consent') say(words().consentLine)
    else if (state === 'clarify' && earlier && !pendingText && reply?.conversationState === 'suggest') say(detailQuestion())
    else if (state === 'failed') say(stopped ? words().stopped : words()[failure])
    else if (state === 'safety') say(safetyMessage(language).dialogue)
  }
  for (const button of exampleButtons) {
    button.onclick = () => {
      const i = Number(button.dataset.example)
      story.value = (language === 'zh' ? examples : englishExamples)[i]
      onInput()
      void begin()
    }
  }
  reset()
  return {
    reset,
    memoryChanged() {
      if (sentMemory !== undefined) reset()
      else if (state === 'consent') repaint()
    },
    get onlineAvailable() {return available},
    leave() {
      // Navigating away while a request is running revokes its authority over the scene.
      invalidate()
      if (state === 'waiting') {
        stopped = true
        state = 'failed'
        say(words().stopped)
        repaint()
      }
      speech.finish()
    },
    enter() {
      if (state === 'opening') setArtPose(story.value ? 'listening' : 'idle')
      else setArtPose(state === 'waiting' ? 'thinking' : 'speaking')
      repaint()
    },
  }
}
