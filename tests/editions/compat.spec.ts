import { test, expect } from '@playwright/test'
import { serveAndCollect } from '../support/serve-drink'

test('opening, input, tuning, measured serving, private collection and PNG', async ({page, context, hasTouch, browserName}, info) => {
  const errors: string[] = []
  const audioRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (/violat.*content security policy/i.test(msg.text())) errors.push(msg.text()) })
  page.on('request', req => { if (/\.m4a/.test(req.url())) audioRequests.push(req.url()) })
  await page.goto('/')
  await expect(page.locator('#adaptiveStringsMode')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#classicStringsMode').click()
  const screenFits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
  await expect(page.locator('.roomBg')).toHaveJSProperty('naturalWidth',640)
  await page.evaluate(async () => { await document.fonts.ready })
  expect(await screenFits()).toBe(true)
  expect(audioRequests).toEqual([])
  expect(await page.locator('#audio').evaluate((a: HTMLAudioElement) => a.paused)).toBe(true)
  await page.locator('#music').click()
  await expect.poll(() => page.locator('#audio').evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0)
  await page.locator('#music').click()
  const story = '比赛散场，我把<em>虚构纸票</em>折好。'
  await page.locator('#story').fill(story)
  if (info.project.name === '320px reduced') {
    await page.setViewportSize({width:320,height:360})
    await expect(page.locator('#story')).toBeFocused()
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true)
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {left:12,right:13,bottom:18,top:8} })
    expect(await page.evaluate(() => getComputedStyle(document.body).paddingLeft)).toBe('12px')
  }
  const submit = page.locator('#toMood')
  if (hasTouch) await submit.tap()
  else await submit.click()
  await expect(page.locator('#tune')).toBeVisible()
  await expect(page.locator('#echoTune')).toContainText('<em>虚构纸票</em>')
  await expect(page.locator('#echoTune em')).toHaveCount(0)
  expect(await screenFits()).toBe(true)
  // Exercise touch hold/release in an engine with trusted touch injection.
  if (hasTouch && browserName === 'chromium') {
    await page.locator('#toMix').tap()
    const bottle = page.locator('.bottleTouch').first()
    await bottle.scrollIntoViewIfNeeded()
    const b = (await bottle.boundingBox())!
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]})
    const amount = () => page.locator('#amounts em').first().innerText().then(parseFloat)
    await expect.poll(amount, {intervals:[30]}).toBeGreaterThan(1)
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]})
    const stopped = await amount()
    await page.waitForTimeout(180)
    expect(await amount()).toBe(stopped)
    await page.locator('#backChoice').tap()
  }
  await serveAndCollect(page, story)
  expect(await screenFits()).toBe(true)
  expect(errors).toEqual([])
})
