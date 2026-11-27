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

test('both archive rooms share a real poured recipe, tags, favorites, private exports and a frozen remake', async ({ page }, info) => {
  const story = '凌晨收好会场的最后一卷胶带。'
  await page.goto(file)
  await page.locator('#story').fill(story)
  await page.locator('#manualTune').click()
  await page.locator('#stringKeys button').first().click()
  await page.locator('#tuneRange').press('End')
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  await page.locator('#keepStory').check()
  await page.locator('#save').click()
  await page.locator('#savedNav').click()
  const row = await page.evaluate(prefix => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith(prefix))!)!), v2)
  await page.getByRole('button',{name:'喜爱',exact:true}).click()
  await page.getByRole('button',{name:'整理手记'}).click()
  await page.getByLabel('私人题记',{exact:true}).fill('仅供自己')
  await page.getByLabel('标签（以逗号分隔）').fill('散场，工作')
  await page.getByRole('button',{name:'保存手记'}).click()
  await page.getByLabel('查找酒名、标签或故事').fill('散场')
  await expect(page.locator('.archive-slip')).toContainText(row.drink.name)
  await expect(page.locator('.archive-slip')).toContainText('仅供自己')
  const shots = process.env.CAPTURE_ARCHIVE
  const device = info.project.name.endsWith('mobile') ? 'mobile' : 'desktop'
  if (shots) await expect(page.locator('#toast')).toBeHidden()
  if (shots) await page.screenshot({ path: resolve(shots, 'vintage-' + device + '.png'), fullPage:true })
  await page.getByRole('button',{name:'记忆陈列柜'}).click()
  await expect(page.locator('.archive-specimens canvas')).toHaveCount(1)
  await expect(page.getByRole('button',{name:'已喜爱'})).toHaveAttribute('aria-pressed','true')
  if (shots) await page.screenshot({ path: resolve(shots, 'cabinet-' + device + '.png'), fullPage:true })
  await page.getByRole('button',{name:'照原方复做'}).click()
  const dialog = page.getByRole('dialog')
  for (const part of row.drink.ingredients) await expect(dialog).toContainText(part.name + '　' + part.amount + ' mL')
  for (const check of await dialog.getByRole('checkbox').all()) await check.check()
  await expect(dialog.getByRole('status')).toHaveText('原方复做完成。')
  await dialog.getByRole('button',{name:'关闭'}).click()
  await page.getByRole('button',{name:'分享酒单'}).click()
  const download = page.waitForEvent('download')
  await dialog.getByRole('button',{name:'下载分享文件'}).click()
  const stream = await (await download).createReadStream()
  const chunks = []
  for await (const chunk of stream!) chunks.push(chunk)
  const json = Buffer.concat(chunks).toString()
  expect(JSON.parse(json).ingredients).toEqual(row.drink.ingredients.map(({ingredientId,name,amount,unit}: {ingredientId:string;name:string;amount:number;unit:string}) => ({ingredientId,name,amount,unit})))
  for (const privateText of [story, '仅供自己', '散场', 'ingredientConstraints', row.id]) expect(json).not.toContain(privateText)
  await page.getByRole('button',{name:'备份与导入'}).click()
  const backup = page.waitForEvent('download')
  await dialog.getByRole('button',{name:'下载收藏备份'}).click()
  const archiveFile = (await (await backup).path())!
  await dialog.getByLabel('选择收藏备份文件').setInputFiles(archiveFile)
  await expect(dialog).toContainText('可新增 0 张')
  await dialog.getByRole('button',{name:'确认导入'}).click()
  await expect(page.locator('.savedItem')).toHaveCount(1)
})

test('archived alcohol is behind the session age confirmation after reopening', async ({ page }) => {
  await page.goto(file)
  await page.locator('[data-example="0"]').click()
  await page.locator('#hard').click()
  await page.locator('#ageConfirm').click()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  await page.locator('#save').click()
  await page.reload()
  await page.locator('#savedNav').click()
  await expect(page.locator('.archive-parts')).toHaveCount(0)
  await expect(page.getByRole('button',{name:'分享酒单'})).toHaveCount(0)
  await page.getByRole('button',{name:'确认年龄并看酒单'}).click()
  await page.locator('#ageCancel').click()
  await expect(page.locator('.archive-parts')).toHaveCount(0)
  await page.getByRole('button',{name:'确认年龄并看酒单'}).click()
  await page.locator('#ageConfirm').click()
  await expect(page.locator('.archive-parts')).toBeVisible()
})
