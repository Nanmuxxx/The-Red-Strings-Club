import {expect, test, type Page} from '@playwright/test'
import {readFile, writeFile, mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {parseAdaptiveReply} from '../../app/src/services/ai/protocol'
import {readDrinkSpec, type AdaptiveDrinkSpec} from '../../app/src/domain/mixology/spec'
import {mapAdaptive} from '../../app/src/engines/advanced/semantic-mapper'
import {targetFlavor} from '../../app/src/engines/advanced/flavor'
import {ingredientById, ingredientIssue} from '../../app/src/engines/advanced/catalog'

const input = process.env.ADAPTIVE_REPLAY_DIR
if (!input) throw Error('Set ADAPTIVE_REPLAY_DIR to a completed validation run containing case-A.json through case-F.json.')
const dir = resolve(input)
const output = resolve(dir,'browser')
const stock = ['green-tea','oolong','black-tea','jasmine','apple','orange','lemon','lime','pear','strawberry','water','milk']

async function pantry(page: Page) {
  await page.locator('#openPantry').click()
  await page.locator('#limitPantry').check()
  for (const ingredient of stock) await page.locator('#availableIngredient').selectOption(ingredient)
  await page.locator('#allergenFields input[value=milk]').check()
  await page.locator('#excludedIngredient').selectOption('orange')
  await page.locator('#taste-freshness').selectOption('1')
  await page.locator('#applyPantry').click()
}
async function serve(page: Page, name: string) {
  await page.locator('#sealStrings').click()
  await page.locator('#toMix').click()
  for (const bottle of await page.locator('.bottleTouch').all()) await bottle.press('Enter')
  await expect(page.locator('#take')).toBeEnabled()
  await page.getByRole('button',{name:/倒出/}).first().click()
  await page.locator('#take').click()
  await page.locator('#save').click()
  const saved = await page.evaluate(() => Object.keys(localStorage)
    .filter(key=>key.startsWith('red-strings-archive-v2:')).map(key=>JSON.parse(localStorage.getItem(key)!))
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0])
  const cup: AdaptiveDrinkSpec = saved.drink
  expect(readDrinkSpec(cup)).toBe(true)
  expect(cup.schemaVersion).toBe('3.0')
  expect(cup.category).toBe('zero-proof')
  expect(cup.ingredientConstraints.available).toEqual(stock)
  expect(cup.ingredientConstraints.allergens).toContain('milk')
  expect(cup.ingredientConstraints.excluded).toContain('orange')
  expect(cup.tastePreferences.freshness).toBe(1)
  for (const line of cup.ingredients) expect(ingredientIssue(ingredientById.get(line.ingredientId)!,cup.ingredientConstraints)).toBeNull()
  expect(cup.ingredients[0].amount).toBeLessThan(cup.recommendedRecipe[0].ml)
  expect(cup.targetFlavor).toEqual(targetFlavor({adaptive:cup.confirmedEmotion},cup.tastePreferences)?.target)
  expect(saved.story).toBeUndefined()
  await page.locator('#result').screenshot({path:resolve(output,name+'-receipt.png')})
  return {archiveId:saved.id, cup, normalized:mapAdaptive(cup.confirmedEmotion)?.contributions}
}
async function tuneStrength(page: Page, slot: number, value: number) {
  await page.locator('.stringKey').nth(slot).click()
  const range = page.locator('#tuneRange')
  await range.press('Home')
  for (let n=0;n<value;n++) await range.press('ArrowRight')
}
async function addString(page: Page, slot: number, name: string, direction: string) {
  await page.locator('.stringKey').nth(slot).click()
  await page.locator('#stringZh').fill(name)
  await page.locator('#intentKeys button[value="'+direction+'"]').click()
  await page.locator('#saveString').click()
}

for (const id of ['A','B','C','D','E','F']) {
  test(id+' · captured suggestion, measured pour, private receipt and remake', async ({page}) => {
    const sample = JSON.parse(await readFile(resolve(dir,'case-'+id+'.json'),'utf8'))
    expect(sample.id).toBe(id)
    expect(['live:qwen-flash','fixture:dry-run']).toContain(sample.source)
    const reply = parseAdaptiveReply(sample.finalReply)
    const proposed = reply.suggestedEmotionProfile
    if (!proposed) throw Error('No final suggestion available for '+id)
    await mkdir(output,{recursive:true})
    // Only replay the final candidate here. Earlier clarification turns stay in the runner's audit.
    let deliveries=0
    await page.route('**/api/bartender/status', r=>r.fulfill({headers:{'X-Bartender-Strings':'adaptive-1'},json:{available:true,provider:'qwen'}}))
    await page.route('**/api/bartender', async r=>{
      expect(r.request().postDataJSON()).toMatchObject({schemaVersion:'2.0',consent:true,turns:[{role:'user',text:sample.story}]})
      deliveries++
      await r.fulfill({headers:{'X-Bartender-Source':'qwen'},json:reply})
    })
    await page.goto('/')
    await page.locator('#story').fill(sample.story)
    await page.locator('#toMood').click()
    expect(deliveries).toBe(0)
    await page.locator('#consentSend').click()
    await page.locator('#acceptSuggestion').click()
    if (proposed.strings.every(s=>s.suggestedIntensity===0)) await tuneStrength(page,0,1)
    await pantry(page)
    const baseline=await serve(page,id)
    const variants=[]
    if (id==='B') {
      await page.locator('#backMood').click()
      await page.locator('#backChoice').click()
      await page.locator('#rejectStrings').click()
      await addString(page,0,'期待','fresh')
      await addString(page,1,'温柔','round')
      await tuneStrength(page,0,9)
      await tuneStrength(page,1,1)
      variants.push(await serve(page,'B-expressed-9-1'))
      await page.locator('#backMood').click()
      await page.locator('#backChoice').click()
      await tuneStrength(page,0,1)
      await tuneStrength(page,1,9)
      variants.push(await serve(page,'B-expressed-1-9'))
      expect(variants[0].cup.targetFlavor).not.toEqual(variants[1].cup.targetFlavor)
      expect(variants[0].cup.baseRecipeId).not.toBe(variants[1].cup.baseRecipeId)
    }
    await page.reload()
    await page.locator('#savedNav').click()
    const item=page.locator('.savedItem').filter({hasText:baseline.cup.name}).last()
    await item.click()
    await page.getByRole('button',{name:'照原方复做'}).click()
    const remake=page.getByRole('dialog',{name:'照原方复做'})
    for (const step of baseline.cup.steps) await expect(remake).toContainText(step)
    for (const line of baseline.cup.ingredients) await expect(remake).toContainText(line.name+'　'+line.amount+' mL')
    for (const box of await remake.getByRole('checkbox').all()) await box.check()
    await expect(remake.getByRole('status')).toHaveText('原方复做完成。')
    expect(deliveries).toBe(1)
    await writeFile(resolve(output,id+'.json'),JSON.stringify({
      source:sample.source, delivery:'recorded reply replayed locally', story:sample.story,
      observed:reply.observedEmotions, suggestedStrings:proposed, guestConfirmed:baseline, explicitGuestVariants:variants,
      remake:'VERIFIED', replayUpstreamCalls:0,
    },null,2)+'\n')
  })
}
