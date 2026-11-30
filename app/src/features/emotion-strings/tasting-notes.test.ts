import { expect, it } from 'vitest'
import { pantryNotes } from './tasting-notes'

it('describes the active ingredient filters separately from a relaxed dislike', () => {
  const limits = {adultConfirmed:false, excluded:['cola'], allergens:['milk'], available:['soda'], tools:['glass']}
  const strict = pantryNotes(limits, ['lime'], false).join(' ')
  expect(strict).toContain('已排除可乐')
  expect(strict).toContain('1 种原料')
  expect(strict).toContain('杯子')
  expect(strict).toContain('过敏原')
  expect(strict).toContain('避开了不喜欢的原料')
  const relaxed = pantryNotes(limits, ['lime'], true).join(' ')
  expect(relaxed).toContain('放宽这项偏好')
  expect(relaxed).toContain('已排除可乐')
  expect(pantryNotes({adultConfirmed:false, excluded:[], allergens:[]}, [], false)).toEqual([])
})
