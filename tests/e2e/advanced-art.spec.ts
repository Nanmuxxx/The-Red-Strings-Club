import { expect, test } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

test('environment selection, reduced motion and the actual advanced pour drive the scene', async ({ page }, info) => {
  await page.route('**/api/bartender/status', route => route.fulfill({json:{available:false}}))
  await page.goto('/?strings=classic')
  const root = page.locator('html')
  const canvas = page.locator('#clubStage')
  const pixels = () => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL())
  const images = new Set<string>()
  for (const name of ['heritage', 'rainy', 'midnight', 'classic', 'heritage']) {
    const settings = page.locator('#artDirection')
    await settings.waitFor({state: 'attached'})
    if (!await settings.isVisible()) {
      await page.locator('#houseNav').click()
      await page.locator('[data-room="settings"]').click()
    }
    await settings.selectOption(name)
    await expect(root).toHaveAttribute('data-environment', name)
    if (await page.locator('dialog[open] #artDirection').count()) await page.keyboard.press('Escape')
    if (name === 'classic') {
      await expect(canvas).toBeHidden()
      continue
    }
    await expect(canvas).toBeVisible()
    const initial = await pixels()
    images.add(initial)
    await page.waitForTimeout(210)
    expect(await pixels()).toBe(initial)
    if (process.env.CAPTURE_ART === '1') {
      const dir = resolve(process.env.EVIDENCE_DIR || 'docs/qa/v07-art')
      await mkdir(dir, {recursive:true})
      await page.evaluate(() => scrollTo(0, 0))
      await page.screenshot({path:resolve(dir, info.project.name + '-' + name + '.png')})
    }
  }
  expect(images.size).toBe(3)
  await page.locator('#story').fill('刚打烊的钟表店里，十二只钟在不同的时刻敲响。')
  await expect(root).toHaveAttribute('data-isack-pose', 'listening')
  await page.locator('#toMood').click()
  await page.locator('#toMix').click()
  await expect(root).toHaveAttribute('data-isack-pose','polishing')
  const cup = page.locator('#mixCanvas')
  await expect(cup).toHaveAttribute('data-total-ml','0')
  await page.locator('.bottleTouch').first().press('Enter')
  await expect(cup).toHaveAttribute('data-pouring','false')
  const actual = Number((await page.locator('#amounts em').first().innerText()).split(' / ')[0])
  expect(actual).toBeGreaterThan(0)
  await expect(cup).toHaveAttribute('data-total-ml', String(actual))
  const ink = await cup.getAttribute('data-liquid')
  expect(ink).toMatch(/^rgb\(/)
  await page.locator('#resetMix').click()
  await expect(cup).toHaveAttribute('data-total-ml','0')
  await page.locator('#standard').click()
  await expect(root).toHaveAttribute('data-isack-pose','serving')
  await expect(page.locator('#result')).toBeVisible()
})

test('adjusting one pour and undoing it restores the exact cup in the paper receipt', async ({page}) => {
  await page.route('**/api/bartender/status', route => route.fulfill({json:{available:false}}))
  await page.goto('/?strings=classic')
  await page.locator('[data-example="0"]').click()
  await page.locator('#toMix').click()
  for (const bottle of await page.locator('.bottleTouch').all()) await bottle.press('Enter')
  await expect(page.locator('#take')).toBeEnabled()
  const volume = await page.locator('#mixVolume').textContent()
  const first = page.locator('.pourRow').first()
  const initial = await first.locator('em').innerText()
  await first.getByRole('button',{name:/补入/}).click()
  await expect(first.locator('.pourExcess')).toHaveText('多出 1 mL')
  await page.locator('#undoPour').click()
  await expect(first.locator('em')).toHaveText(initial)
  await expect(first.locator('.pourExcess')).toBeHidden()
  await expect(page.locator('#mixVolume')).toHaveText(volume!)
  await page.locator('#resetMix').click()
  await expect(page.locator('#mixVolume')).toHaveText('0 mL')
  await page.locator('#undoPour').click()
  await expect(page.locator('#mixVolume')).toHaveText(volume!)
  await page.locator('#take').click()
  await expect(page.locator('#ingredients b').first()).toHaveText(initial.split(' / ')[0]+' mL')
})

test('the turntable recalls independent mix levels and mute after reload and resumes when unmuted', async ({page}) => {
  // Observe real Web Audio gain automation without recording a user's audio.
  await page.addInitScript(() => {
    const gains = new Map<AudioParam, number>()
    const ramp = AudioParam.prototype.setTargetAtTime
    AudioParam.prototype.setTargetAtTime = function(value, start, decay) {
      gains.set(this, value)
      return ramp.call(this, value, start, decay)
    }
    Object.defineProperty(window, 'barGains', { get: () => [...gains.values()].sort((a,b) => a - b) })
  })
  await page.goto('/')
  const settings = async () => {
    await page.locator('#houseNav').click()
    await page.locator('[data-room="settings"]').click()
  }
  await settings()
  const music = page.getByRole('slider',{name:'留声机',exact:true})
  const rain = page.getByRole('slider',{name:'窗外雨声'})
  const effects = page.getByRole('slider',{name:'琴弦与酒具'})
  await music.focus()
  await music.press('Home')
  await rain.focus()
  await rain.press('Home')
  await rain.press('ArrowRight')
  await page.getByLabel('全部静音').check()
  await page.reload()
  await settings()
  await expect(music).toHaveValue('0')
  await expect(rain).toHaveValue('1')
  await expect(effects).toHaveValue('100')
  await expect(page.getByLabel('全部静音')).toBeChecked()
  await expect(page.locator('#audio')).toHaveJSProperty('paused',true)
  await page.getByLabel('全部静音').uncheck()
  await expect(music).toHaveValue('0')
  await expect(page.locator('#settingsMusic')).toHaveText('暂停《吧台余灯》')
  const gains = () => page.evaluate(() => Reflect.get(window,'barGains') as number[])
  await expect.poll(gains).toEqual([0, 0.005, 0.55, 1])
  await page.getByLabel('全部静音').check()
  await expect.poll(gains).toEqual([0, 0, 0.005, 1])
})
