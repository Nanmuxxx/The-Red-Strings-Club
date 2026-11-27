import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const file = pathToFileURL(resolve('dist/index.html')).href
const v1 = 'red-strings-recipes-v1'
const v2 = 'red-strings-archive-v2'

test('read an original collection alongside damaged v2 data without overwriting it', async ({ page }) => {
  await page.goto(file)
  const oldStory = '从旧酒单夹带来的一晚'
  const original = JSON.stringify([{key:'spark', story:oldStory, alcohol:false, chord:[7,3,0,0,0,0], amounts:[23,10,70,20]}])
  await page.evaluate(({key, data, next}) => {
    localStorage.setItem(key, data)
    localStorage.setItem(next, '{')
  }, {key:v1, data:original, next:v2})
  await page.reload()
  await page.locator('#savedNav').click()
  await page.locator('#list button').filter({hasText:'看酒单'}).click()
  await expect(page.locator('#drinkName')).toHaveText('掌声还没散')
  await expect(page.locator('#receiptStory')).toContainText(oldStory)
  await expect(page.locator('#ingredients b').first()).toHaveText('23 mL')
  expect(await page.evaluate(key => localStorage.getItem(key), v1)).toBe(original)
  expect(await page.evaluate(key => localStorage.getItem(key), v2)).toBe('{')
})

test('explicit opt-in keeps the story with its drink', async ({ page }) => {
  await page.goto(file)
  const story = '我想把今晚的乌龙茶记下来。'
  await page.locator('#story').fill(story)
  await page.locator('#toMood').click()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  await expect(page.locator('#keepStory')).not.toBeChecked()
  await page.locator('#keepStory').check()
  await page.locator('#save').click()
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), v2)).toContain(story)
  await page.reload()
  await page.locator('#savedNav').click()
  await page.locator('#list button').filter({hasText:'看酒单'}).click()
  await expect(page.locator('#receiptStory')).toContainText(story)
})
