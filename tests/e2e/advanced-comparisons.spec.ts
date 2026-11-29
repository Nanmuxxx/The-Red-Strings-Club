import sample from '../../docs/qa/isack/live/encore/sample.json' with { type: 'json' }
import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { ordering, type EmotionString } from '../../app/src/domain/model'
import { validateAdvancedSpec } from '../../app/src/domain/mixology/spec'
import { recommend, assess } from '../../app/src/engines/advanced'
import { type TastePreferences } from '../../app/src/domain/mixology/types'

interface Input {
  key: EmotionString
  preferences?: TastePreferences
  available?: string[]
}
const groups: { name: string; cases: [Input, Input] }[] = [
  { name: 'emotion', cases: [{ key: 'spark' }, { key: 'quiet' }] },
  {
    name: 'taste',
    cases: [
      { key: 'warm', preferences: { sweetness: -1 } },
      { key: 'warm', preferences: { sweetness: 1 } },
    ],
  },
  {
    name: 'pantry',
    cases: [
      { key: 'rain', available: ['orange', 'soda'] },
      { key: 'rain', available: ['apple', 'soda'] },
    ],
  },
]
const story = '散场后我留下来，陪朋友把礼堂最后一排椅子叠好。'
for (const group of groups)
  test('paired offline cups · ' + group.name, async ({ page, context }, info) => {
    await context.setOffline(true)
    const device = info.project.name.endsWith('mobile') ? 'mobile' : 'desktop'
    const capture = process.env.CAPTURE_MIXOLOGY === '1'
    const results: string[] = []
    for (const [index, input] of group.cases.entries()) {
      const chord = ordering.map((k) => (k === input.key ? 10 : 0))
      const prefs = input.preferences ?? {}
      const limits = { excluded: [], allergens: [], adultConfirmed: false, available: input.available }
      await page.goto(pathToFileURL(resolve('dist/index.html')).href)
      await page.locator('#story').fill(story)
      await page.locator('#manualTune').click()
      await page.locator('#stringKeys button').nth(ordering.indexOf(input.key)).click()
      await page.locator('#tuneRange').press('End')
      if (input.available || input.preferences) {
        await page.locator('#openPantry').click()
        for (const [axis, value] of Object.entries(prefs))
          await page.locator('#taste-' + axis).selectOption(String(value))
        if (input.available) {
          await page.locator('#limitPantry').check()
          for (const id of input.available) await page.locator('#availableIngredient').selectOption(id)
        }
        await page.locator('#applyPantry').click()
      }
      const entry = { key: input.key, story, alcohol: false, chord }
      const search = recommend(entry, prefs, limits)
      const best = search.candidates[0]
      await expect(page.locator('#tuneRecipe')).toHaveText(best.recipe.name)
      const dir = resolve('docs/qa/mixology', group.name + '-' + (index + 1))
      if (capture) await mkdir(dir, { recursive: true })
      await page.locator('#toMix').click()
      for (const b of await page.locator('.bottleTouch').all()) await b.click()
      await expect(page.locator('#take')).toBeEnabled()
      if (capture)
        await page.screenshot({
          path: resolve(dir, device + '-mix.png'),
          fullPage: true,
          animations: 'disabled',
        })
      await page.locator('#take').click()
      await expect(page.locator('#drinkName')).toHaveText(best.recipe.name)
      await page.locator('#save').click()
      const drink = await page.evaluate(
        () =>
          Object.keys(localStorage)
            .filter((k) => k.startsWith('red-strings-archive-v2:'))
            .map((k) => JSON.parse(localStorage.getItem(k)!))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0].drink,
      )
      expect(validateAdvancedSpec(drink)).toBe(true)
      expect(drink.confirmedEmotion.levels).toEqual(chord)
      expect(drink.recommendedRecipe).toEqual(best.lines)
      expect(drink.ingredients.map((p: { amount: number }) => p.amount)).toEqual(
        best.lines.map((l) => l.ml),
      )
      expect(JSON.stringify(drink)).not.toContain(story)
      const finished = assess(best, best.lines, limits)
      expect(drink.estimatedFlavor).toEqual(finished.estimated)
      results.push(JSON.stringify(drink.ingredients))
      if (capture && device === 'desktop') {
        await writeFile(
          resolve(dir, 'case.json'),
          JSON.stringify(
            {
              input: { entry, preferences: prefs, constraints: limits },
              candidates: search.candidates.map((c) => ({
                recipe: c.recipe.id,
                score: c.score,
                lines: c.lines,
              })),
              validation: finished,
              finalDrink: drink,
            },
            null,
            2,
          ) + '\n',
        )
        const wait = page.waitForEvent('download')
        await page.locator('#export').click()
        await (await wait).saveAs(resolve(dir, 'receipt.png'))
      }
    }
    expect(results[0]).not.toBe(results[1])
  })

test('archived DrinkSpec 1.0 keeps original wording, quantities and PNG ink alongside unknown versions', async ({
  page,
}) => {
  const historical = structuredClone(sample.finalDrink)
  historical.name = '存档中的旧名字'
  historical.steps = ['照旧酒单写下的做法。']
  const raw = JSON.stringify({ id: 'historical', createdAt: '2026-11-27', drink: historical })
  const future = JSON.stringify({ id: 'future', createdAt: '', drink: { schemaVersion: '99' } })
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await page.evaluate(
    ({ raw, future }) => {
      localStorage.setItem('red-strings-archive-v2:historical', raw)
      localStorage.setItem('red-strings-archive-v2:future', future)
    },
    { raw, future },
  )
  await page.locator('#savedNav').click()
  await expect(page.locator('#list')).toContainText('部分本地记录无法读取')
  await page.locator('#list .ghost').click()
  await expect(page.locator('#drinkName')).toHaveText(historical.name)
  await expect(page.locator('#steps')).toHaveText(historical.steps[0])
  await expect(page.locator('#ingredients b').first()).toHaveText(
    historical.ingredients[0].amount + ' mL',
  )
  const ink: string[] = []
  await page.exposeFunction('recordInk', (t: string) => ink.push(t))
  await page.evaluate(() => {
    const fill = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (t, ...args) {
      void window.recordInk(t)
      fill.call(this, t, ...args)
    }
  })
  const wait = page.waitForEvent('download')
  await page.locator('#export').click()
  await wait
  expect(ink).toContain(historical.name)
  expect(ink).toContain(historical.ingredients[0].amount + ' mL')
  expect(await page.evaluate(() => localStorage.getItem('red-strings-archive-v2:historical'))).toBe(raw)
  expect(await page.evaluate(() => localStorage.getItem('red-strings-archive-v2:future'))).toBe(future)
})

test('failed on-demand naming keeps the same validated local drink', async ({ page }) => {
  await page.route('**/api/bartender/status', (route) =>
    route.fulfill({ json: { available: true, provider: 'qwen' } }),
  )
  let sent = 0
  await page.route('**/api/bartender/narrative', (route) => {
    sent++
    expect(route.request().postDataJSON().summary).toBe('')
    return route.fulfill({ status: 502, json: { error: { code: 'invalid_output' } } })
  })
  await page.goto('/?strings=classic')
  await page.locator('#story').fill(story)
  await page.locator('#toMood').click()
  await page.locator('#consentLocal').click()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  const title = await page.locator('#drinkName').innerText()
  const before = await page.locator('#ingredients').innerText()
  expect(sent).toBe(0)
  await page.locator('.naming summary').click()
  await page.locator('#nameWithIsack').click()
  await expect(page.locator('.naming [role=status]')).toContainText('已保留本地酒名')
  await expect(page.locator('#drinkName')).toHaveText(title)
  expect(await page.locator('#ingredients').innerText()).toBe(before)
  await page.locator('#save').click()
  const stored = await page.evaluate(
    () =>
      JSON.parse(
        localStorage.getItem(
          Object.keys(localStorage).find((k) => k.startsWith('red-strings-archive-v2:'))!,
        )!,
      ).drink,
  )
  expect(validateAdvancedSpec(stored)).toBe(true)
  expect(sent).toBe(1)
})

test('a nonstandard valid pour keeps its exact millilitres in paper, saved record and downloaded PNG', async ({
  page,
}) => {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await page.locator('[data-example="0"]').click()
  await page.locator('#openPantry').click()
  await page.locator('#limitPantry').check()
  for (const id of ['apple', 'soda']) await page.locator('#availableIngredient').selectOption(id)
  await page.locator('#applyPantry').click()
  await page.locator('#toMix').click()
  const selected = await page.locator('#amounts em').first().innerText()
  const target = Number(selected.split('/')[1].replace('mL', '').trim())
  for (const bottle of await page.locator('.bottleTouch').all()) await bottle.press('Enter')
  await expect(page.locator('#take')).toBeEnabled()
  await page.getByRole('button', { name: '补入苹果汁 1 毫升' }).press('Enter')
  const actual = target + 1
  await expect(page.locator('#amounts em').first()).toHaveText(actual + ' / ' + target + ' mL')
  await page.locator('#take').click()
  await page.locator('#save').click()
  await page.reload()
  await page.locator('#savedNav').click()
  await page.locator('#list .ghost').click()
  await expect(page.locator('#ingredients b').first()).toHaveText(actual + ' mL')
  const ink: string[] = []
  await page.exposeFunction('recordInk', (text: string) => ink.push(text))
  await page.evaluate(() => {
    const fill = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (t, ...args) {
      void window.recordInk(t)
      fill.call(this, t, ...args)
    }
  })
  const downloading = page.waitForEvent('download')
  await page.locator('#export').click()
  await downloading
  expect(ink).toContain('苹果汁')
  expect(ink).toContain(actual + ' mL')
  expect(ink.join('')).toContain('原建议')
})
