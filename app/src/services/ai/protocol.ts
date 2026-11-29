import { parseCupDedication, type CupDedication } from './narrative'
// Wire format used only for a single conversation at the bar.
import { parseAdaptiveProfile, type AdaptiveEmotionProfile } from '../../domain/adaptive'
import { ordering, type EmotionProfile } from '../../domain/model'
import { parseMemoryContext, type MemoryContext } from './memory-context'
import { chordInfo, validLevels } from '../../engines/emotion'

export type Language = 'zh' | 'en'
type Turn = { role: 'user' | 'isack'; text: string }

export interface BartenderRequest {
  schemaVersion: '1.0' | '1.1' | '2.0'
  memory?: MemoryContext
  requestId: string
  consent: true
  language: Language
  turns: Turn[]
}

type ClassicSuggestion = EmotionProfile & { source: 'suggested' }
interface DialogueReply<Version extends string, Suggestion> {
  schemaVersion: Version
  dialogue: string
  conversationState: 'clarify' | 'suggest' | 'safety'
  storySummary: string
  cupDedication?: CupDedication
  /** Tentative observations about the story, confined to this conversation. */
  observedEmotions: string[]
  /** Starting points for the expression the guest may want to give this drink. */
  suggestedEmotionProfile: Suggestion | null
  suggestionReason: string
  clarificationQuestion: string | null
  readyForTuning: boolean
  optionalChoices: string[]
}

export type BartenderReply = DialogueReply<'1.0', ClassicSuggestion>
export type AdaptiveReply = DialogueReply<'2.0', AdaptiveEmotionProfile>
export type ConversationReply = BartenderReply | AdaptiveReply

function invalid(): never {
  // This message can cross a trust boundary. Keep it independent of input.
  throw new TypeError('Invalid bartender protocol data')
}

function objectWith(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  const record = value as Record<string, unknown>
  if (Object.keys(record).length !== keys.length || !keys.every(key => Object.hasOwn(record, key))) invalid()
  return record
}

function field(value: unknown, max: number, empty = false): string {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value)) invalid()
  const text = value.trim()
  if (!text && !empty) invalid()
  return text
}

function strings(value: unknown, count: number, length: number): string[] {
  if (!Array.isArray(value) || value.length > count) invalid()
  return Array.from(value, item => field(item, length))
}

export function parseRequest(value: unknown): BartenderRequest {
  if (!value || typeof value !== 'object' || !('schemaVersion' in value)) invalid()
  const version = value.schemaVersion
  if (version !== '1.0' && version !== '1.1' && version !== '2.0') invalid()
  const withMemory = version === '1.1' || (version === '2.0' && Object.hasOwn(value, 'memory'))
  const keys = ['schemaVersion', 'requestId', 'consent', 'language', 'turns']
  if (withMemory) keys.push('memory')
  const data = objectWith(value, keys)
  if (data.consent !== true) invalid()
  if (data.language !== 'zh' && data.language !== 'en') invalid()
  const id = data.requestId
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) invalid()
  if (!Array.isArray(data.turns) || data.turns.length > 7 || data.turns.length % 2 !== 1) invalid()
  const turns = Array.from(data.turns, (entry, index): Turn => {
    const turn = objectWith(entry, ['role', 'text'])
    const role = index % 2 === 0 ? 'user' : 'isack'
    if (turn.role !== role) invalid()
    return { role, text: field(turn.text, role === 'user' ? 180 : 720) }
  })
  return { schemaVersion: version, ...(withMemory ? { memory: parseMemoryContext(data.memory) } : {}), requestId: id, consent: true, language: data.language, turns }
}

function profile(value: unknown): NonNullable<BartenderReply['suggestedEmotionProfile']> {
  const data = objectWith(value, ['source', 'lead', 'levels'])
  const lead = ordering.find(key => key === data.lead)
  if (!lead || data.source !== 'suggested' || !validLevels(data.levels)) invalid()
  const levels = [...data.levels]
  if (chordInfo({ key: lead, chord: levels })?.main !== lead) invalid()
  return { source: 'suggested', lead, levels }
}

function parseDialogue<V extends '1.0' | '2.0', P>(
  value: unknown, version: V, parseSuggestion: (value: unknown) => P,
): DialogueReply<V, P> {
  const hasDedication = !!value && typeof value === 'object' && Object.hasOwn(value, 'cupDedication')
  const data = objectWith(value, [
    ...(hasDedication ? ['cupDedication'] : []),
    'schemaVersion', 'dialogue', 'conversationState', 'storySummary', 'observedEmotions',
    'suggestedEmotionProfile', 'suggestionReason', 'clarificationQuestion', 'readyForTuning', 'optionalChoices',
  ])
  if (data.schemaVersion !== version) invalid()
  const state = data.conversationState
  if (state !== 'clarify' && state !== 'suggest' && state !== 'safety') invalid()
  const ready = state === 'suggest'
  if (data.readyForTuning !== ready || (hasDedication && !ready)) invalid()
  const cupDedication = hasDedication ? parseCupDedication(data.cupDedication) : undefined
  const reason = field(data.suggestionReason, 220, !ready)
  const question = data.clarificationQuestion === null ? null : field(data.clarificationQuestion, 160)
  const suggestion = data.suggestedEmotionProfile === null ? null : parseSuggestion(data.suggestedEmotionProfile)
  const choices = strings(data.optionalChoices, 3, 60)
  if ((question !== null) !== (state === 'clarify') || (suggestion !== null) !== ready) invalid()
  // Adaptive providers can also return bounded conversational text with a palette.
  // The client offers choice buttons exclusively during clarification. Such text cannot
  // edit a string or set a flavor. Classic and safety keep their original contract.
  const allowsChoices = state === 'clarify' || (version === '2.0' && ready)
  if ((!ready && reason) || (!allowsChoices && choices.length)) invalid()
  const storySummary = field(data.storySummary, 240, true)
  const observedEmotions = strings(data.observedEmotions, 6, 48)
  if (state === 'safety' && (observedEmotions.length || storySummary)) invalid()
  return {
    schemaVersion: version, dialogue: field(data.dialogue, 420), conversationState: state,
    storySummary, observedEmotions, suggestedEmotionProfile: suggestion,
    ...(cupDedication ? {cupDedication} : {}),
    suggestionReason: reason, clarificationQuestion: question, readyForTuning: ready, optionalChoices: choices,
  }
}

export function parseReply(value: unknown): BartenderReply {
  return parseDialogue(value, '1.0', profile)
}

export function parseAdaptiveReply(value: unknown): AdaptiveReply {
  return parseDialogue(value, '2.0', value => parseAdaptiveProfile(value, 'suggested'))
}

// Local guard for direct disclosures, also available without consent or connectivity.
// A model may recognize additional cases; lack of a match gives no assurance of safety.
const crisisSignals = [
  /(?<!不|没|沒有|没有|并不|並不)(?:想|要|准备|打算|决定|计划|忍不住想)(?:去|立刻|马上|要)?(?:自杀|自殺|輕生|轻生|(?:结束|結束)(?:自己的|我的)?生命|傷害自己|伤害自己|自残|自殘|割腕|跳楼|跳樓)/u,
  /(?:我|今晚|现在|真的|实在|實在)(?:已经|已經|真的|很|快要|已经快|已經快)?(?:想死|不想活|活不下去|撐不下去想死|不想再活)/u,
  /(?:已经|已經|刚刚|剛剛)(?:吞了(?:一整瓶|很多)|割(?:了)?腕|割伤了自己|伤害了自己)/u,
  /\b(?:i(?:'m| am) (?:actively )?suicidal|(?:i (?:want|plan|intend|need) to|i(?:'m| am) (?:going|about|planning) to|i (?:will|might)) (?:kill myself|end my (?:life|own life)|end it all|commit suicide|hurt myself|harm myself|take my own life|self[- ]harm|die))\b/iu,
  /\b(?:i don'?t want to (?:live|be alive)|i can(?:no|')t keep myself safe|i (?:just |already )?(?:overdosed|took an overdose)|thinking (?:of|about) (?:suicide|killing myself))\b/iu,
]

export function safetyReply(text: string, language: Language): BartenderReply | null {
  if (!crisisSignals.some(pattern => pattern.test(text.normalize('NFKC').replace(/[’‘]/g, "'")))) return null
  return safetyMessage(language)
}

export function safetyMessage(language: Language): BartenderReply {
  const dialogue = language === 'zh'
    ? '先把杯子放在这儿。请让一个你信任的人现在过来陪你，或者给当地的专业危机支持服务打个电话。如果你已经受伤，或眼下可能伤害自己，请立刻联系当地急救服务。'
    : 'Let’s leave the glass here. Please ask someone you trust to stay with you now, or reach a local crisis professional. If you’re injured or might hurt yourself soon, contact local emergency services now.'
  return {
    schemaVersion: '1.0', dialogue, conversationState: 'safety', storySummary: '', observedEmotions: [],
    suggestedEmotionProfile: null, suggestionReason: '', clarificationQuestion: null, readyForTuning: false, optionalChoices: [],
  }
}
