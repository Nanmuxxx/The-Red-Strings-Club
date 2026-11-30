import { test, expect, type Page, type TestInfo } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

// Playwright installs this binding before the PNG export assertion.
declare global {
  interface Window { recordInk: (value: string) => Promise<void> }
}

const story = '比赛散场后，我把掌声留在这杯里。'

function isFoundation(info: TestInfo) {
  return info.project.name.startsWith('foundation-')
}

function appURL(info: TestInfo) {
  const archived = 'competition/v0.1/index.html'
  const file = isFoundation(info) ? 'dist/index.html' : existsSync(archived) ? archived : 'index.html'
  if (!isFoundation(info)) {
    const hash = createHash('sha256').update(readFileSync(file)).digest('hex')
    expect(hash).toBe('11d8f92f97497a572e5714b2220a547c201631f41b4b9aa0c5cbe773fe2b5d4a')
  }
  return pathToFileURL(resolve(file)).href
}

async function snapshot(page: Page, info: TestInfo, scene: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  if (process.env.CAPTURE_EVIDENCE !== '1') return
  await expect(page.locator('#toast')).toBeHidden()
  const dir = resolve(process.env.EVIDENCE_DIR || 'docs/qa/screenshots')
  mkdirSync(dir, { recursive: true })
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: resolve(dir, info.project.name + '-' + scene + '.png'), fullPage: true, animations: 'disabled' })
}

async function waitForArt(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map(img => img.decode()))
  })
  const fonts = await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family))
  expect(fonts).toEqual(expect.arrayContaining(['Fusion', 'VT', 'Yellowtail']))
  await expect(page.locator('.roomBg')).toHaveJSProperty('naturalWidth', 640)
  await expect.poll(() => page.locator('#sign').evaluate((c: HTMLCanvasElement) =>
    c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some(Boolean))).toBe(true)
}

async function amounts(page: Page) {
  return page.locator('#amounts em').evaluateAll(nodes => nodes.map(node => {
    const [actual, standard] = node.textContent!.match(/\d+(?:\.\d+)?/g)!.map(Number)
    return { actual, standard }
  }))
}

async function tap(page: Page, selector: string, mobile: boolean) {
  if (mobile) await page.locator(selector).tap()
  else await page.locator(selector).click()
}

async function slowPour(page: Page, mobile: boolean) {
  const bottle = page.locator('.bottleTouch').first()
  await bottle.scrollIntoViewIfNeeded()
  const rect = (await bottle.boundingBox())!
  const x = rect.x + rect.width / 2
  const y = rect.y + rect.height / 2
  if (mobile) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x, y}]})
    await expect.poll(async () => (await amounts(page))[0].actual, { intervals:[30] }).toBeGreaterThan(1)
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]})
    await cdp.detach()
  } else {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await expect.poll(async () => (await amounts(page))[0].actual, { intervals:[30] }).toBeGreaterThan(1)
    await page.mouse.up()
  }
}

test('offline story, six strings, measured pour, receipt and archive', async ({ page, context }, info) => {
  const mobile = info.project.name.endsWith('mobile')
  const foundation = isFoundation(info)
  const network: string[] = []
  const problems: string[] = []
  context.on('request', req => { if (/^https?:/.test(req.url())) network.push(req.url()) })
  page.on('pageerror', e => problems.push(e.message))
  await context.setOffline(true)
  await page.goto(appURL(info))
  await waitForArt(page)
  await page.locator('#speech').click()
  await expect(page.locator('#line')).toContainText('坐吧')
  await snapshot(page, info, 'club')
  await page.locator('#credits').click()
  await expect(page.locator('#licenseBody')).toContainText('Yellowtail')
  await page.locator('#closeCredits').click()
  await page.locator('#toMood').click()
  await expect(page.locator('#storyError')).toContainText('写')
  if (!foundation) await page.locator('#music').click() // Frozen competition edition uses explicit playback.
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => page.locator('#audio').evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0)

  await page.locator('#story').fill(story)
  await page.locator('#toMood').click()
  await expect(page.locator('#echoTune')).toContainText(story)
  await expect(page.locator('#stringKeys button')).toHaveCount(6)
  await expect(page.locator('#soft')).toHaveAttribute('aria-pressed', 'true')
  if (foundation) await page.locator('#legacyMode').click()
  await expect(page.locator('#tuneRecipe')).toHaveText('掌声还没散')
  await expect(page.locator('#tuneSummary')).toContainText('70%')
  await snapshot(page, info, 'tune')
  const recommended = await page.locator('#tuneParts').innerText()
  await page.locator('#stringKeys button').nth(1).click()
  await page.locator('#stronger').click()
  expect(await page.locator('#tuneParts').innerText()).not.toBe(recommended)
  await page.locator('#makeLead').click()
  await expect(page.locator('#tuneRecipe')).toHaveText('雨停在门口')
  const chosen = await page.locator('#tuneSummary').innerText()
  await page.locator('#edit').click()
  await expect(page.locator('#story')).toHaveValue(story)
  await page.locator('#toMood').click()
  await expect(page.locator('#tuneSummary')).toHaveText(chosen)
  await page.locator('#hard').click()
  if (foundation) {
    await page.locator('#ageCancel').click()
    await expect(page.locator('#soft')).toHaveAttribute('aria-pressed', 'true')
    await page.locator('#hard').click()
    await page.locator('#ageConfirm').click()
  }
  await expect(page.locator('#tuneParts')).toContainText('金酒')
  await page.locator('#soft').click()
  await expect(page.locator('#tuneParts')).toContainText('冷乌龙茶')
  await page.locator('#toMix').click()
  await expect(page.locator('#take')).toBeDisabled()
  await page.locator('#backChoice').click()
  await expect(page.locator('#tuneSummary')).toHaveText(chosen)
  await page.locator('#toMix').click()
  const emptyGlass = await page.locator('#mixCanvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  await slowPour(page, mobile)
  const first = (await amounts(page))[0]
  expect(first.actual).toBeGreaterThan(0)
  expect(first.actual).toBeLessThan(first.standard)
  if (foundation) {
    await page.locator('#savedNav').click()
    await expect(page.locator('#shelf')).toBeVisible()
    await page.locator('#leaveShelf').click()
    await expect(page.locator('#mix')).toBeVisible()
    expect((await amounts(page))[0].actual).toBe(first.actual)
  }
  const count = await page.locator('.bottleTouch').count()
  for (let i = 1; i < count; i++) {
    await tap(page, '.bottleTouch:nth-child(' + (i + 1) + ')', mobile)
    await expect.poll(async () => {
      const row = (await amounts(page))[i]
      return row.actual === row.standard
    }).toBe(true)
  }
  const poured = (await amounts(page)).map(r => r.actual)
  expect(poured[0]).toBe(first.actual)
  expect(await page.locator('#mixCanvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())).not.toBe(emptyGlass)
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#music').click()
  await expect(page.locator('#audio')).toHaveJSProperty('paused', true)
  await snapshot(page, info, 'mix')
  await page.locator('#take').click()
  await expect(page.locator('#chordReceipt')).toContainText(chosen)
  await expect(page.locator('#steps li')).toHaveCount(3)
  await expect(page.locator('#swap')).toContainText('换')
  await expect(page.locator('#result')).toContainText('15 mL')
  const receipt = await page.locator('#ingredients').innerText()
  const displayed = (await page.locator('#ingredients b').allTextContents()).filter(v => v.includes('mL')).map(v => parseInt(v, 10))
  expect(displayed).toEqual(poured)
  await snapshot(page, info, 'receipt')
  await page.locator('#backMood').click()
  expect((await amounts(page)).map(r => r.actual)).toEqual(poured)
  await page.locator('#take').click()

  const print: string[] = []
  // Record the actual text painted onto the downloaded PNG, alongside its signature.
  await page.exposeFunction('recordInk', (value: string) => print.push(value))
  await page.evaluate(() => {
    const native = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function(...args: Parameters<typeof native>) {
      void window.recordInk(args[0])
      native.apply(this, args)
    }
  })
  const downloadEvent = page.waitForEvent('download')
  await page.locator('#export').click()
  const downloaded = await downloadEvent
  expect(downloaded.suggestedFilename()).toMatch(/\.png$/i)
  const png = readFileSync((await downloaded.path())!)
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(print).toEqual(expect.arrayContaining(poured.map(v => v + ' mL')))
  await page.locator('#save').click()
  await page.reload()
  await expect(page.locator('#club')).toBeVisible()
  await expect(page.locator('#story')).toHaveValue('')
  await expect(page.locator('#audio')).toHaveJSProperty('paused', true)
  if (foundation) {
    const stored = await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('red-strings-archive-v2:')).map(key => localStorage.getItem(key)).join(''))
    expect(stored).toBeTruthy()
    expect(stored).not.toContain(story)
  }
  await page.locator('#savedNav').click()
  await page.locator('#list button').filter({ hasText: '看酒单' }).first().click()
  await expect(page.locator('#ingredients')).toHaveText(receipt.replace(/\n/g, ''), { useInnerText: false })
  expect(network).toEqual([])
  expect(problems).toEqual([])
})

test('all six leads yield distinct recipes and muted strings can recover', async ({ page }, info) => {
  await page.goto(appURL(info))
  await page.locator('[data-example="0"]').click()
  if (isFoundation(info)) await page.locator('#legacyMode').click()
  const names: string[] = []
  const expected = ['掌声还没散', '雨停在门口', '下一班月台', '凌晨来信', '留一盏灯', '沿河吹风']
  for (let i = 0; i < expected.length; i++) {
    await page.locator('#stringKeys button').nth(i).click()
    await page.locator('#tuneRange').press('End')
    if (await page.locator('#makeLead').isEnabled()) await page.locator('#makeLead').click()
    names.push(await page.locator('#tuneRecipe').innerText())
  }
  expect(names).toEqual(expected)
  for (const btn of await page.locator('#stringKeys button').all()) {
    await btn.click()
    await page.locator('#tuneRange').press('Home')
  }
  await expect(page.locator('#toMix')).toBeDisabled()
  await page.locator('#stronger').click()
  await expect(page.locator('#toMix')).toBeEnabled()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  await expect(page.locator('#drinkName')).toHaveText('沿河吹风')
  await page.locator('#again').click()
  await expect(page.locator('#story')).toHaveValue('')
})

test('scenes fit at narrow and intermediate widths with a full story', async ({ page }, info) => {
  const mobile = info.project.name.endsWith('mobile')
  const sizes = mobile ? [[320, 700], [390, 844]] : [[768, 1024], [820, 1180], [1024, 768]]
  const text = '今天把比赛现场记在这里。'.repeat(20).slice(0, 180)
  async function fits() {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  }
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.goto(appURL(info))
    await fits()
    await page.locator('#story').fill(text)
    await page.locator('#toMood').click()
    await expect(page.locator('#echoTune')).toContainText(text)
    await fits()
    await page.locator('#toMix').click()
    await fits()
    await page.locator('#standard').click()
    await expect(page.locator('#result')).toBeVisible()
    await fits()
  }
})

test('ambient character motion and keyboard pours work at normal motion speed', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(appURL(info))
  await waitForArt(page)
  if (isFoundation(info)) {
    const canvas = page.locator('#clubStage')
    await expect(canvas).toBeVisible()
    const pixels = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL())
    const initial = await pixels()
    await expect.poll(pixels).not.toBe(initial)
  } else {
    const initial = await page.locator('#actor').getAttribute('src')
    await expect.poll(() => page.locator('#actor').getAttribute('src')).not.toBe(initial)
  }
  await expect(page.locator('#line')).toContainText('还留在你心里')
  await page.locator('[data-example="0"]').click()
  await page.locator('#toMix').click()
  const button = page.locator('.bottleTouch').first()
  await button.focus()
  await button.press('Enter')
  await expect.poll(async () => {
    const row = (await amounts(page))[0]
    return row.actual === row.standard && row.actual > 0
  }).toBe(true)
  await page.locator('#resetMix').click()
  expect((await amounts(page)).every(part => part.actual === 0)).toBe(true)
})
