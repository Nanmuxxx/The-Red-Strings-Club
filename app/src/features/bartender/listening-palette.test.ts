import { expect, it } from 'vitest'
import { parseAdaptiveProfile } from '../../domain/adaptive'
import { adaptiveStories } from '../../../../tests/fixtures/adaptive-stories'
import { extendPalette, selectedProfile } from './listening-palette'

it('keeps overflow available, keeps deselections and reconciles repeated names across positional IDs', () => {
  const [a,b,c] = adaptiveStories.map(s => s.reply.suggestedEmotionProfile!)
  const first = extendPalette(null,a)
  const second = extendPalette(first,b)
  second.selected.delete('note-2')
  const updated = {...b.strings[0],suggestedIntensity:2,stance:'possible' as const}
  const all = extendPalette(second,{...c, strings:[updated,...c.strings]})
  expect(all.rows).toHaveLength(9)
  expect(all.selected.has('note-2')).toBe(false)
  expect(all.latest.size).toBe(4)
  expect(all.rows[3]).toMatchObject({id:'note-4', suggestedIntensity:2, stance:'possible'})
  expect(all.rows[0]).toEqual(a.strings[0])
  expect([...all.selected]).toEqual(['note-1','note-3','note-4','note-5','note-6','note-7'])
  expect(parseAdaptiveProfile(selectedProfile(all),'suggested').strings).toHaveLength(6)
})
