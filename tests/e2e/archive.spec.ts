import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const file = pathToFileURL(resolve('dist/index.html')).href
const v1 = 'red-strings-recipes-v1'
const v2 = 'red-strings-archive-v2:'
const damaged = v2 + 'damaged'
function collected(prefix: string) {
  return Object.keys(localStorage).filter(key => key.startsWith(prefix)).map(key => localStorage.getItem(key)).join('')
}

test('read an original collection alongside damaged v2 data without overwriting it', async ({ page }) => {
  await page.goto(file)
  const oldStory = '从旧酒单夹带来的一晚'
  const original = JSON.stringify([{key:'spark', story:oldStory, alcohol:false, chord:[7,3,0,0,0,0], amounts:[23,10,70,20]}])
  await page.evaluate(({key, data, next}) => {
    localStorage.setItem(key, data)
    localStorage.setItem(next, '{')
  }, {key:v1, data:original, next:damaged})
  await page.reload()
  await page.locator('#savedNav').click()
  await page.locator('#list button').filter({hasText:'看酒单'}).click()
  await expect(page.locator('#drinkName')).toHaveText('掌声还没散')
  await expect(page.locator('#receiptStory')).toContainText(oldStory)
  await expect(page.locator('#ingredients b').first()).toHaveText('23 mL')
  expect(await page.evaluate(key => localStorage.getItem(key), v1)).toBe(original)
  expect(await page.evaluate(key => localStorage.getItem(key), damaged)).toBe('{')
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
  await expect.poll(() => page.evaluate(collected, v2)).toContain(story)
  await page.reload()
  await page.locator('#savedNav').click()
  await page.locator('#list button').filter({hasText:'看酒单'}).click()
  await expect(page.locator('#receiptStory')).toContainText(story)
  await page.locator('#backMood').click()
  page.once('dialog', dialog => dialog.dismiss())
  await page.getByRole('button', {name:/删除酒单/}).click()
  await expect(page.locator('#list .savedItem')).toHaveCount(1)
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', {name:/删除酒单/}).click()
  await expect(page.locator('#list .savedItem')).toHaveCount(0)
  await page.reload()
  await page.locator('#savedNav').click()
  await expect(page.locator('#list')).toContainText('空')
  expect(await page.evaluate(collected, v2)).not.toContain(story)
})

test('storage rejection leaves a readable receipt available in this session', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError') }
  })
  await page.goto(file)
  await page.locator('[data-example="0"]').click()
  await page.locator('#legacyMode').click()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  await page.locator('#save').click()
  await expect(page.locator('#toast')).toContainText('本次会话')
  await page.locator('#savedNav').click()
  await page.locator('#list button').filter({hasText:'看酒单'}).click()
  await expect(page.locator('#drinkName')).toHaveText('掌声还没散')
  await page.reload()
  await page.locator('#savedNav').click()
  await expect(page.locator('#list')).toContainText('空')
})

test('two tabs saving different drinks preserve both entries', async ({ page, context }) => {
  const other = await context.newPage()
  await Promise.all([page, other].map(async (tab, i) => {
    await tab.goto(file)
    await tab.locator('[data-example="' + i + '"]').click()
    await tab.locator('#legacyMode').click()
    await tab.locator('#toMix').click()
    await tab.locator('#standard').click()
  }))
  await Promise.all([page.locator('#save').click(), other.locator('#save').click()])
  await page.reload()
  await page.locator('#savedNav').click()
  await expect(page.locator('#list .savedItem')).toHaveCount(2)
  await expect(page.locator('#list')).toContainText('掌声还没散')
  await expect(page.locator('#list')).toContainText('下一班月台')
})
