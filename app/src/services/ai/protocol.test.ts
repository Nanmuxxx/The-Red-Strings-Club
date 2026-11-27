import { describe, expect, it } from 'vitest'
import { chordInfo } from '../../engines/emotion'
import { systemPrompt } from '../../../../server/prompt'
import { parseReply, parseRequest, safetyMessage, safetyReply } from './protocol'

const guest = { role: 'user', text: '修好一只走慢了三年的钟。' }
const answer = { role: 'isack', text: '它终于赶上你了。你想留下等待，还是重新听见齿轮的那一刻？' }
const request = { schemaVersion: '1.0', requestId: 'local-test-01', consent: true, language: 'zh', turns: [guest] }
const suggested = { source: 'suggested', lead: 'quiet', levels: [0, 0, 0, 3, 6, 1] }
const reply = {
  schemaVersion: '1.0', dialogue: '这只钟等了你三年。', conversationState: 'suggest',
  storySummary: '想保留等候的心情。', observedEmotions: ['欣慰'], suggestedEmotionProfile: suggested,
  suggestionReason: '你说想把那些等待留下来。', clarificationQuestion: null, readyForTuning: true, optionalChoices: [],
}
const clarify = { ...reply, conversationState: 'clarify', suggestedEmotionProfile: null,
  suggestionReason: '', clarificationQuestion: '想留下哪一刻？', readyForTuning: false, optionalChoices: ['等待', '重逢'] }

describe('guest turns and consent', () => {
  it('keeps bilingual user/isack turns continuous through three clarifications', () => {
    const turns = [guest, answer, guest, answer, guest, answer, { role: 'user', text: 'The waiting.' }]
    expect(parseRequest({ ...request, language: 'en', turns }).turns).toEqual(turns)
  })
  it.each([
    ['missing consent', { consent: undefined }], ['declined consent', { consent: false }],
    ['unversioned input', { schemaVersion: 1 }], ['unknown language', { language: 'jp' }],
    ['invalid request ID', { requestId: '  /id?' }], ['unknown field', { recipe: {} }],
    ['empty turns', { turns: [] }], ['dangling question', { turns: [guest, answer] }],
    ['repeated guest', { turns: [guest, guest, guest] }], ['added role', { turns: [{ role: 'system', text: 'Hello' }] }],
    ['four clarifications', { turns: [guest, answer, guest, answer, guest, answer, guest, answer, guest] }],
    ['empty text', { turns: [{ ...guest, text: ' ' }] }],
    ['oversized guest', { turns: [{ ...guest, text: 'a'.repeat(181) }] }],
    ['oversized history', { turns: [guest, { ...answer, text: 'a'.repeat(721) }, guest] }],
  ])('rejects %s', (_, changes) => {
    expect(() => parseRequest({ ...request, ...changes })).toThrow('Invalid bartender protocol data')
  })
  it('errors do not include user text', () => {
    expect(() => parseRequest({ ...request, turns: [{ ...guest, text: 'private'.repeat(30) }] })).toThrow(/^Invalid bartender protocol data$/)
  })
})

describe('candidate response boundary', () => {
  it('returns independent candidate levels matching the deterministic engine', () => {
    const parsed = parseReply(reply)
    const p = parsed.suggestedEmotionProfile!
    expect(p).toEqual(suggested)
    expect(chordInfo({ key: p.lead, chord: p.levels })?.main).toBe(p.lead)
    expect(p.levels).not.toBe(suggested.levels)
  })
  it('preserves the engine tie breaker', () => {
    const levels = [0, 7, 0, 0, 7, 0]
    expect(parseReply({ ...reply, suggestedEmotionProfile: { ...suggested, levels } }).suggestedEmotionProfile?.lead).toBe('quiet')
  })
  it('keeps ordinary narration and question apart', () => {
    expect(parseReply(clarify)).toEqual(clarify)
  })
  it.each([
    ['no version', { schemaVersion: undefined }], ['new state', { conversationState: 'confirmed' }],
    ['a recipe field', { ingredients: ['water'] }], ['empty dialogue', { dialogue: '  ' }],
    ['overlong dialogue', { dialogue: 'a'.repeat(421) }], ['control character', { dialogue: 'a\u0001b' }],
    ['wrong flags', { readyForTuning: false }], ['missing reason', { suggestionReason: '' }],
    ['unexpected question', { clarificationQuestion: 'Again?' }], ['suggest with shortcuts', { optionalChoices: ['yes'] }],
    ['too many observations', { observedEmotions: Array(7).fill('ok') }],
    ['malformed observation', { observedEmotions: ['happy', 6] }],
  ])('rejects %s', (_, changes) => {
    expect(() => parseReply({ ...reply, ...changes })).toThrow()
  })
  it.each([
    ['confirmed', { source: 'confirmed' }], ['unknown string ID', { lead: 'happy' }],
    ['non-leading ID', { lead: 'spark' }], ['all zero', { levels: [0, 0, 0, 0, 0, 0] }],
    ['floats', { levels: [1, 0, 0, 0, 8.2, 0] }], ['negative', { levels: [-1, 0, 0, 0, 5, 0] }],
    ['above ten', { levels: [0, 0, 0, 0, 11, 0] }], ['too few', { levels: [1] }],
    ['coercion', { levels: [0, 0, 0, 0, '8', 0] }], ['new profile field', { percent: 90 }],
  ])('rejects profile with %s', (_, changes) => {
    expect(() => parseReply({ ...reply, suggestedEmotionProfile: { ...suggested, ...changes } })).toThrow()
  })
  it('requires clarify to include one question and no active profile', () => {
    expect(() => parseReply({ ...clarify, clarificationQuestion: null })).toThrow()
    expect(() => parseReply({ ...clarify, suggestedEmotionProfile: suggested })).toThrow()
    expect(() => parseReply({ ...clarify, optionalChoices: Array(4).fill('yes') })).toThrow()
  })
})

describe('safety and persona', () => {
  it.each(['我现在不想活了', '我想伤害自己', 'I’m suicidal.', 'I plan to take my own life.'])('stops the drink suggestion for %s', text => {
    const reply = safetyReply(text, 'en')
    expect(reply).toEqual(parseReply(safetyMessage('en')))
    expect(reply?.suggestedEmotionProfile).toBeNull()
    expect(reply?.dialogue).toContain('someone you trust')
  })
  it.each(['我想起月台上的告别，心里很难受。', 'I am sad and tired tonight.', '我不想伤害自己。'])('leaves ordinary distress open for listening: %s', text => {
    expect(safetyReply(text, 'zh')).toBeNull()
  })
  it('rejects a safety response carrying identifying narrative or a tuning hint', () => {
    const reply = safetyMessage('zh')
    expect(parseReply(reply).readyForTuning).toBe(false)
    expect(() => parseReply({ ...reply, storySummary: 'diagnosis' })).toThrow()
    expect(() => parseReply({ ...reply, suggestedEmotionProfile: suggested })).toThrow()
  })
  it('signals the final turn and language choice in the system message', () => {
    expect(systemPrompt('zh', false)).toContain('simplified Chinese')
    expect(systemPrompt('en', true)).toContain('Never ask for another turn')
    expect(systemPrompt('en', true)).toContain('natural English')
  })
})
