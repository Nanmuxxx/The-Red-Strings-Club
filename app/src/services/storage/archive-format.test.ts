import { describe, expect, it } from 'vitest'
import { buildDrinkSpec } from '../../engines/recipe'
import { backupArchive, parseBackup, shareDrink } from './archive-format'
const entry = { key:'spark' as const, alcohol:false, story:'' }
const amounts = buildDrinkSpec(entry,'recommended').ingredients.map(p => p.amount)
const drink = buildDrinkSpec({ ...entry, amounts },'final')
const row = { id:'archive-1', createdAt:'2026-11-23', drink, story:'私人原文',
  annotation:{ favorite:true, tags:['私藏'], inscription:'私人题记' }, archiveVersion:3 as const }
describe('private archive file boundary', () => {
  it('keeps the full snapshot on backup and only includes stories after consent', () => {
    const data = parseBackup(JSON.stringify(backupArchive([row], false)))[0]
    expect(data.drink).toEqual(drink)
    expect(data.annotation).toEqual(row.annotation)
    expect(data.story).toBeUndefined()
    expect(parseBackup(JSON.stringify(backupArchive([row], true)))[0].story).toBe(row.story)
  })
  it('refuses malformed and duplicate backups before writes', () => {
    expect(() => parseBackup(JSON.stringify(backupArchive([row,row], false)))).toThrow()
    expect(() => parseBackup(JSON.stringify({...row,drink:{...drink,totalVolumeMl:0}}))).toThrow()
    expect(() => parseBackup(JSON.stringify({...row,archiveVersion:32}))).toThrow()
  })
  it('projects recipe, card and story shares separately', () => {
    expect(shareDrink(row,'recipe')).not.toHaveProperty('lead')
    expect(shareDrink(row,'card')).not.toHaveProperty('story')
    const card = shareDrink(row,'story')
    expect(card.story).toBe(row.story)
    expect(card).not.toHaveProperty('annotation')
    expect(card).not.toHaveProperty('id')
  })
})
