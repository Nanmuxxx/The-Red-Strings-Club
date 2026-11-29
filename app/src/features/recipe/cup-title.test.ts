import { expect, it, vi } from 'vitest'
import { parseReply } from '../../services/ai/protocol'
import { readDrinkSpec, buildAdvancedSpec, flavorNotes } from '../../domain/mixology/spec'
import type { Entry } from '../../domain/model'
import type { Narrative } from '../../services/ai/narrative'
import { assess, recommend } from '../../engines/advanced'
import { createCupTitle, titleReceipt } from './cup-title'

const dedication = { name: '夜航灯', inscription: '一扇窗还亮着。', dialogue: '留给今晚。' }
const entry: Entry = {story:'sensitive story for the scene only', key:'quiet', alcohol:false, chord:[0,0,0,0,8,0]}
const constraints = {adultConfirmed:false, excluded:[], allergens:[]}
const candidate = recommend(entry, {}, constraints).candidates[0]
const plan = {mode:'advanced' as const, candidate, constraints, preferences:{}}

it('validates a story dedication as text only, and accepts historical responses without it', () => {
  const reply = {schemaVersion:'1.0', dialogue:'听你说。',conversationState:'suggest',storySummary:'',
    observedEmotions:[],suggestedEmotionProfile:{source:'suggested',levels:entry.chord,lead:entry.key},
    suggestionReason:'可以从这根弦试起。',clarificationQuestion:null,readyForTuning:true,optionalChoices:[]}
  expect(parseReply({...reply,cupDedication:dedication}).cupDedication).toEqual(dedication)
  expect(parseReply(reply).cupDedication).toBeUndefined()
  for (const bad of [{...dedication,name:'100毫升'},{...dedication,ingredients:[]}, {...dedication,dialogue:''}])
    expect(() => parseReply({...reply,cupDedication:bad})).toThrow()
})

it('titles immediately without another call, carries the name to measured receipts and leaves the measured flavor intact', () => {
  const request = vi.fn()
  const state = createCupTitle(vi.fn(), request)
  state.open({dedication},{entry,plan})
  expect(state.current).toEqual(dedication)
  const cup = buildAdvancedSpec(entry,{},constraints,candidate,candidate.lines,assess(candidate,candidate.lines,constraints))
  const titled = titleReceipt(cup,state.current)
  expect(titled).toMatchObject({id:cup.id,name:dedication.name,narrative:{...dedication,flavor:flavorNotes(cup.estimatedFlavor)}})
  expect(readDrinkSpec(titled)).toBe(true)
  expect(titleReceipt(titled,{...dedication,name:'另一个名字'})).toBe(titled)
  state.reject()
  expect(state.current).toBeUndefined()
  state.restore()
  expect(state.current).toEqual(dedication)
  state.open(undefined,{entry,plan})
  expect(state.current).toBeUndefined()
  expect(request).not.toHaveBeenCalled()
})

it('does not send the story in a fallback and ignores stale or refused suggestions', async () => {
  let complete!: (n: Narrative) => void
  const request = vi.fn((_payload:object,_signal:AbortSignal) => new Promise<Narrative>(resolve=>{complete=resolve}))
  const paint = vi.fn()
  const state = createCupTitle(paint,request)
  state.open({},{entry,plan})
  expect(request).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(request.mock.calls[0][0])).not.toContain(entry.story)
  state.open({dedication},{entry,plan})
  expect(request.mock.calls[0][1].aborted).toBe(true)
  complete({...dedication,name:'过时杯名',flavor:'清爽'})
  await new Promise(resolve=>setTimeout(resolve,0))
  expect(state.current?.name).toBe(dedication.name)
  expect(paint).toHaveBeenLastCalledWith(dedication,false)
})
