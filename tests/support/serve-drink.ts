import { expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readDrinkSpec } from '../../app/src/domain/mixology/spec'
import type { SavedDrink } from '../../app/src/services/storage/archive'

/** The same visible controls are used for fixture and live acceptance. */
export async function serveAndCollect(page: Page, story: string, exportPath?: string) {
  await expect(page.locator('#soft')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#toMix').click()
  for (const bottle of await page.locator('.bottleTouch').all()) await bottle.click()
  await expect(page.locator('#take')).toBeEnabled()
  const amounts = (await page.locator('#amounts em').allTextContents()).map(text => parseInt(text, 10))
  await page.locator('#take').click()
  await expect(page.locator('#result')).toBeVisible()
  await expect(page.locator('#keepStory')).not.toBeChecked()
  await page.locator('#save').click()
  const record = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('red-strings-archive-v2:'))
    return key ? JSON.parse(localStorage.getItem(key)!) as SavedDrink : null
  })
  expect(JSON.stringify(record)).not.toContain(story)
  expect(record).toBeTruthy()
  const spec = record!.drink
  expect(readDrinkSpec(spec)).toBe(true)
  expect(spec.stage).toBe('final')
  if (spec.schemaVersion === '3.0') throw Error('Expected a Classic receipt in this walkthrough')
  expect(spec.confirmedEmotion.source).toBe('confirmed')
  expect(spec.ingredients.map(i => i.amount)).toEqual(amounts)
  const download = page.waitForEvent('download')
  await page.locator('#export').click()
  const file = await download
  const png = await readFile((await file.path())!)
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  if (exportPath) await file.saveAs(exportPath)
  return spec
}
