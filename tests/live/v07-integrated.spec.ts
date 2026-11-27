import { expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseReply, type BartenderReply } from '../../app/src/services/ai/protocol'
import { parseNarrative } from '../../app/src/services/ai/narrative'
import { validateAdvancedSpec } from '../../app/src/domain/mixology/spec'

test.use({ baseURL: 'http://127.0.0.1:8797', viewport: { width: 1440, height: 900 }, video: 'on' })

test('metered Beijing Qwen, private pantry, frozen pour, naming and archive replay', async ({ page, request }) => {
  test.skip(process.env.RUN_V07_LIVE !== '1', 'Explicit paid live acceptance only')
  const dir = resolve('docs/v07/evidence/live')
  await mkdir(dir, { recursive: true })
  const record = (name: string, value: unknown) =>
    writeFile(resolve(dir, name + '.json'), JSON.stringify(value, null, 2) + '\n')
  const story = '傍晚替邻居修好一把会漏雨的黄伞，他在伞柄上系了纸折的小鲸鱼。我想把意外收到礼物的喜悦留作主弦，再留一点好奇。'
  const clarification = '我最想记住纸鲸鱼从伞柄晃下来的惊喜。喜悦最强，其次是好奇。'
  const hasQwen = await request.get('/api/bartender/status')
  expect(await hasQwen.json()).toEqual({ available: true, provider: 'qwen' })

  await page.goto('/')
  await page.locator('#houseNav').click()
  await page.locator('[data-room="pantry"]').click()
  const pantry = page.locator('#privatePantry')
  for (const name of ['鲜橙汁','无糖苏打水']) await pantry.getByRole('checkbox',{name,exact:true}).check()
  await pantry.locator('summary').click()
  for (const name of ['杯子','量杯']) await pantry.getByRole('checkbox',{name,exact:true}).check()
  await pantry.getByRole('combobox',{name:'清爽度'}).selectOption('1')
  await page.locator('#storePrivatePantry').click()
  await expect(page.locator('#privatePantry')).toBeHidden()
  await page.locator('#story').fill(story)
  await page.locator('#toMood').click()
  await expect(page.locator('#consentSend')).toBeVisible()
  const replies: BartenderReply[] = []
  for (let i = 0; i < 2; i++) {
    const waiting = page.waitForResponse(r => r.url().endsWith('/api/bartender') && r.request().method() === 'POST')
    if (i) await page.locator('#story').fill(clarification)
    await page.locator(i ? '#toMood' : '#consentSend').click()
    const response = await waiting
    expect(response.status()).toBe(200)
    expect(response.headers()['x-bartender-source']).toBe('qwen')
    const reply = parseReply(await response.json())
    replies.push(reply)
    await record('conversation', { fictional: true, story, ...(i ? { clarification } : {}), source: 'qwen', replies })
    if (reply.conversationState === 'suggest') break
    expect(reply.conversationState).toBe('clarify')
  }
  const proposal = replies.at(-1)!
  expect(proposal.readyForTuning).toBe(true)
  await page.locator('#acceptSuggestion').click()
  await expect(page.locator('#advancedMode')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#usePrivatePantry').check()
  await expect(page.locator('#tuneParts')).toContainText('鲜橙汁')
  await page.locator('#toMix').click()
  for (const bottle of await page.locator('.bottleTouch').all()) await bottle.click()
  await expect(page.locator('#take')).toBeEnabled()
  const actualMl = (await page.locator('#amounts em').allTextContents()).map(row => parseInt(row, 10))
  await page.locator('#take').click()
  await expect(page.locator('#result')).toBeVisible()
  const ingredients = await page.locator('#ingredients').innerText()
  const steps = await page.locator('#steps li').allTextContents()
  const originalName = await page.locator('#drinkName').innerText()
  await page.locator('.naming summary').click()
  const authorization = page.locator('.naming input[type=checkbox]')
  await expect(authorization).not.toBeChecked()
  await expect(page.locator('.naming .storyConsent')).toContainText(proposal.storySummary)
  await authorization.check()
  const pending = page.waitForResponse(r => r.url().endsWith('/api/bartender/narrative'))
  await page.locator('#nameWithIsack').click()
  const response = await pending
  const input = response.request().postDataJSON()
  const output: unknown = await response.json()
  await record('naming', { capturedAt: new Date().toISOString(), source: response.headers()['x-bartender-source'], http: response.status(), input, output })
  expect(response.status()).toBe(200)
  expect(response.headers()['x-bartender-source']).toBe('qwen')
  expect(Object.keys(input).sort()).toEqual(['requestId','consent','summary','recipe','levels','lead','lines','adultConfirmed'].sort())
  expect(input.summary).toBe(proposal.storySummary)
  expect(input.lines.map((part: { ml: number }) => part.ml)).toEqual(actualMl)
  const prose = parseNarrative(output)
  await expect(page.locator('#drinkName')).toHaveText(prose.name)
  expect(await page.locator('#ingredients').innerText()).toBe(ingredients)
  expect(await page.locator('#steps li').allTextContents()).toEqual(steps)
  await expect(page.locator('#keepStory')).not.toBeChecked()
  await page.locator('#save').click()
  const saved: unknown = await page.evaluate(() => {
    const id = Object.keys(localStorage).find(key => key.startsWith('red-strings-archive-v2:'))
    return id ? JSON.parse(localStorage.getItem(id)!).drink : null
  })
  if (!validateAdvancedSpec(saved)) throw new Error('Expected a valid archived DrinkSpec 2.0')
  expect(saved.confirmedEmotion.levels).toEqual(proposal.suggestedEmotionProfile!.levels)
  expect(saved.ingredients.map(p => p.amount)).toEqual(actualMl)
  expect(saved.tastePreferences.freshness).toBe(1)
  expect(saved.ingredientConstraints.available?.sort()).toEqual(['orange','soda'])
  expect(saved.steps).toEqual(steps)
  expect(saved.narrative).toEqual(prose)
  expect(JSON.stringify(saved)).not.toContain(story)
  await record('cup', { originalName, actualMl, formulaAfterNaming: saved })
  const download = page.waitForEvent('download')
  await page.locator('#export').click()
  const png = resolve(dir, 'receipt.png')
  await (await download).saveAs(png)
  expect((await readFile(png)).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  await page.locator('#drinkName').scrollIntoViewIfNeeded()
  await page.locator('#result .paper').screenshot({ path: resolve(dir, 'named-cup.png') })
  await page.locator('#savedNav').click()
  await expect(page.locator('.archive-slip')).toContainText(prose.name)
  await page.locator('#shelf').screenshot({path:resolve(dir,'vintage.png')})
  await page.getByRole('button',{name:'记忆陈列柜'}).click()
  await page.locator('#shelf').screenshot({path:resolve(dir,'cabinet.png')})
  await page.getByRole('button',{name:'照原方复做'}).click()
  const remake = page.getByRole('dialog',{name:'照原方复做'})
  for (const step of await remake.getByRole('checkbox').all()) await step.check()
  await expect(remake.getByRole('status')).toContainText('原方复做完成')
})
