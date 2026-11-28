import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { mixedColor } from '../../app/src/art/glass'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

async function enterTuner(page: Page) {
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await page.locator('#story').fill('那天收摊以后，我们在雨里又走了一站。')
  await page.locator('#toMood').click()
  await expect(page.locator('#advancedMode')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#soft')).toHaveAttribute('aria-pressed', 'true')
}

async function capture(page: Page, info: TestInfo, scene: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  if (process.env.CAPTURE_EVIDENCE !== '1') return
  const dir = resolve(process.env.EVIDENCE_DIR || 'docs/qa/mixology/ui')
  await mkdir(dir, { recursive: true })
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: resolve(dir, info.project.name + '-' + scene + '.png'), fullPage: true })
}

async function amount(page: Page, index = 0) {
  return parseInt(await page.locator('#amounts em').nth(index).innerText(), 10)
}

async function releaseAt(page: Page, touch: boolean, minimum: number) {
  const bottle = page.locator('.bottleTouch').first()
  await bottle.scrollIntoViewIfNeeded()
  const box = (await bottle.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  if (touch) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await expect.poll(() => amount(page), { intervals: [20] }).toBeGreaterThanOrEqual(minimum)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  } else {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await expect.poll(() => amount(page), { intervals: [20] }).toBeGreaterThanOrEqual(minimum)
    await page.mouse.up()
  }
}

test('empty pantry, ingredient exclusion, tools and unresolved allergens stay hard constraints', async ({ page }, info) => {
  await enterTuner(page)
  await page.locator('#openPantry').click()
  await page.locator('#limitPantry').check()
  await page.locator('#applyPantry').click()
  await expect(page.locator('#toMix')).toBeDisabled()
  await expect(page.locator('#legacyMode')).toBeDisabled()
  await expect(page.locator('#tuneReason')).toContainText('未找到')

  await page.locator('#openPantry').click()
  for (const id of ['apple', 'orange', 'soda']) await page.locator('#availableIngredient').selectOption(id)
  await page.locator('#excludedIngredient').selectOption('orange')
  await page.locator('#limitTools').check()
  await page.locator('#toolFields input[value=glass]').check()
  await page.locator('#toolFields input[value=measure]').check()
  await page.locator('#taste-sweetness').selectOption('-1')
  await capture(page, info, 'pantry')
  await page.locator('#applyPantry').click()
  await expect(page.locator('#toMix')).toBeEnabled()
  await expect(page.locator('#tuneParts')).toContainText('苹果汁')
  await expect(page.locator('#tuneParts')).not.toContainText('鲜橙汁')
  await page.locator('#formulaNotes summary').click()
  await expect(page.locator('#formulaReasons')).toContainText('苹果汁')
  await page.locator('#formulaNotes summary').click()
  await capture(page, info, 'tuning')
  await page.locator('#openPantry').click()
  await page.locator('#allergenFields input[value=milk]').check()
  await page.locator('#applyPantry').click()
  await expect(page.locator('#toMix')).toBeDisabled()
  await page.locator('#openPantry').click()
  await page.locator('#clearPantry').click()
  await page.locator('#closePantry').click()
  await expect(page.locator('#toMix')).toBeDisabled()
  await page.locator('#openPantry').click()
  await page.locator('#clearPantry').click()
  await page.locator('#applyPantry').click()
  await expect(page.locator('#toMix')).toBeEnabled()
  await page.locator('#legacyMode').click()
  await expect(page.locator('#legacyMode')).toHaveAttribute('aria-pressed', 'true')
})

test('actual bottle substitution and early release reach the flavor meter, practice and corrected receipt offline', async ({ page }, info) => {
  const mobile = info.project.name.endsWith('mobile')
  await enterTuner(page)
  await page.locator('#openPantry').click()
  await page.locator('#limitPantry').check()
  for (const id of ['orange', 'apple', 'soda']) await page.locator('#availableIngredient').selectOption(id)
  await page.locator('#applyPantry').click()
  await page.locator('#formulaNotes summary').click()
  await page.locator('#candidateChoice').selectOption({ label: '原始基础比例 · 橘色潮汐 · 75/105 mL' })
  await page.locator('#toMix').click()
  await expect(page.locator('#flavorTracks [role=img]')).toHaveCount(6)
  await page.locator('#bottleOptions summary').click()
  await page.getByRole('combobox', { name: '替换鲜橙汁' }).selectOption('apple')
  await expect(page.locator('.bottleTouch').first()).toHaveAccessibleName(/倒入苹果汁/)
  await expect(page.locator('#mixReason')).toContainText('鲜橙汁换成苹果汁')
  const meter = page.locator('.meterRail').first()
  const empty = await meter.getAttribute('aria-label')
  await releaseAt(page, mobile, 3)
  const actual = await amount(page)
  expect(actual).toBeGreaterThan(0)
  expect(actual).toBeLessThan(75)
  await expect(page.locator('#mixVolume')).toHaveText(actual + ' mL')
  await expect(meter).not.toHaveAttribute('aria-label', empty!)
  await expect(page.getByRole('combobox', { name: '替换苹果汁' })).toBeDisabled()
  await page.locator('#bottleOptions summary').click()
  await expect(page.locator('#take')).toBeDisabled()
  await expect(page.locator('#mixCheck')).toContainText('还差无糖苏打水')
  await page.locator('#practice').click()
  await expect(page.locator('#practiceResult')).toContainText('苹果汁 ' + actual + ' mL')
  await page.locator('#closePractice').click()
  await page.locator('.bottleTouch').nth(1).press('Enter')
  await expect.poll(() => amount(page, 1)).toBe(105)
  await expect(page.locator('#take')).toBeEnabled()
  await capture(page, info, 'pour')
  await page.locator('#adjustMix').click()
  await expect(page.locator('#take')).toBeEnabled()
  await expect(page.locator('#mixVolume')).toHaveText('180 mL')
  await page.locator('#take').click()
  await expect(page.locator('#ingredients')).toContainText('苹果汁')
})

test('an early release inside the recipe range is carried through to the actual saved drink', async ({ page }, info) => {
  const mobile = info.project.name.endsWith('mobile')
  await enterTuner(page)
  await page.locator('#openPantry').click()
  await page.locator('#limitPantry').check()
  for (const id of ['orange', 'soda']) await page.locator('#availableIngredient').selectOption(id)
  await page.locator('#applyPantry').click()
  await page.locator('#formulaNotes summary').click()
  await page.locator('#candidateChoice').selectOption({ label: '原始基础比例 · 橘色潮汐 · 75/105 mL' })
  await page.locator('#toMix').click()
  for (const bottle of await page.locator('.bottleTouch').all()) await bottle.press('Enter')
  await expect(page.locator('#take')).toBeEnabled()
  const initialMeter = await page.locator('.meterRail').first().getAttribute('aria-label')
  await releaseAt(page, mobile, 81)
  const actual = await amount(page)
  expect(actual).toBeGreaterThan(75)
  expect(actual).toBeLessThanOrEqual(90)
  await expect(page.locator('#take')).toBeEnabled()
  await expect(page.locator('.meterRail').first()).not.toHaveAttribute('aria-label', initialMeter!)
  const benchRgb = await page.locator('#mixCanvas').evaluate((canvas: HTMLCanvasElement) => {
    const rgba = canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height - 23, 1, 1).data
    return Array.from(rgba.slice(0, 3))
  })
  expect('rgb(' + benchRgb.join(',') + ')').toBe(mixedColor(['鲜橙汁', '无糖苏打水'], [actual, 105], ['orange', 'soda']))
  await page.locator('#take').click()
  const receiptRgb = await page.locator('#largeGlass canvas').evaluate((canvas: HTMLCanvasElement) =>
    Array.from(canvas.getContext('2d')!.getImageData(52, 70, 1, 1).data.slice(0, 3)))
  expect(receiptRgb).toEqual(benchRgb)
  await page.locator('#save').click()
  const saved = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(value => value.startsWith('red-strings-archive-v2:'))!
    return JSON.parse(localStorage.getItem(key)!).drink
  })
  expect(saved.schemaVersion).toBe('2.0')
  expect(saved.recommendedRecipe[0].ml).toBe(75)
  expect(saved.ingredients[0].amount).toBe(actual)
  expect(saved.totalVolumeMl).toBe(actual + 105)
  const download = page.waitForEvent('download')
  await page.locator('#export').click()
  const png = await readFile((await (await download).path())!)
  const exportRgb = await page.evaluate(async encoded => {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ink = canvas.getContext('2d')!
    ink.drawImage(image, 0, 0)
    image.close()
    return Array.from(ink.getImageData(755, 155, 1, 1).data.slice(0, 3))
  }, png.toString('base64'))
  expect(exportRgb).toEqual(benchRgb)
  if (process.env.CAPTURE_EVIDENCE === '1') {
    const dir = resolve(process.env.EVIDENCE_DIR || 'docs/qa/mixology/ui')
    await mkdir(dir, { recursive: true })
    await writeFile(resolve(dir, info.project.name + '-glass.json'), JSON.stringify({
      size: page.viewportSize(), recommended: saved.recommendedRecipe, actual: saved.ingredients,
      finalVolumeMl: saved.totalVolumeMl, benchRgb, receiptRgb, exportRgb,
    }, null, 2) + '\n')
  }
})


test('青柠船坞可记录 30/15/137 mL，也能只倒出多余的朗姆酒', async ({ page }, info) => {
  await enterTuner(page)
  await page.locator('#hard').click()
  await page.locator('#ageConfirm').click()
  await page.locator('#openPantry').click()
  await page.locator('#limitPantry').check()
  for (const id of ['rum', 'lime', 'cola']) await page.locator('#availableIngredient').selectOption(id)
  await page.locator('#applyPantry').click()
  await page.locator('#toMix').click()
  const activate = async (button: ReturnType<Page['locator']>) => {
    if (info.project.name.endsWith('mobile')) await button.tap()
    else await button.click()
  }
  for (const bottle of await page.locator('.bottleTouch').all()) await activate(bottle)
  await expect(page.locator('#take')).toBeEnabled()
  await activate(page.locator('.bottleTouch').first())
  expect(await amount(page)).toBe(25)
  const rum = page.locator('.pourRow').nth(0)
  const cola = page.locator('.pourRow').nth(2)
  for (let i = 0; i < 5; i++) await activate(rum.getByRole('button', { name: /补入/ }))
  await activate(cola.getByRole('button', { name: /倒出/ }))
  for (let i = 0; i < 2; i++) await activate(cola.getByRole('button', { name: /补入/ }))
  await expect(page.locator('#mixVolume')).toHaveText('182 mL')
  await capture(page, info, 'custom-pour')
  await activate(page.locator('#take'))
  await expect(page.locator('#ingredients b')).toHaveText(['30 mL', '15 mL', '137 mL'])
  await page.locator('#save').click()
  await page.locator('#backMood').click()
  await activate(rum.getByRole('button', { name: /倒出/ }))
  expect(await amount(page)).toBe(25)
  expect(await amount(page, 1)).toBe(15)
  expect(await amount(page, 2)).toBe(137)
  await expect(page.locator('#take')).toBeEnabled()
  await page.reload()
  await page.locator('#savedNav').click()
  await page.getByRole('button', { name: '确认年龄并看酒单' }).click()
  await page.locator('#ageConfirm').click()
  await page.locator('#list .ghost').click()
  await expect(page.locator('#ingredients b')).toHaveText(['30 mL', '15 mL', '137 mL'])
})
