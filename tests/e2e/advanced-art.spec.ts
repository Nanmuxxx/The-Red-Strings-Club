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
