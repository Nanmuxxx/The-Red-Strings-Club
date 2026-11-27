import { expect, test, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const url = pathToFileURL(resolve('dist/index.html')).href
async function cabinet(page: Page) {
  await page.locator('#houseNav').click()
  await page.locator('[data-room="pantry"]').click()
  return page.locator('#privatePantry')
}
test('saved inventory drives the next cup, deletion removes it and hard limits survive opt-out', async ({page,context},info)=>{
  await context.setOffline(true)
  await page.goto(url)
  const room = await cabinet(page)
  await room.getByLabel('鲜橙汁',{exact:true}).check()
  await room.getByLabel('无糖苏打水',{exact:true}).check()
  await room.locator('summary').click()
  await room.getByLabel('杯子',{exact:true}).check()
  await room.getByLabel('量杯',{exact:true}).check()
  await room.getByRole('combobox',{name:'甜度',exact:true}).selectOption('-1')
  const dir = resolve('docs/v07/evidence',info.project.name)
  if (process.env.CAPTURE_V07) {
    await mkdir(dir,{recursive:true})
    await room.screenshot({path:resolve(dir,'pantry.png')})
  }
  await page.locator('#storePrivatePantry').click()
  await expect(page.locator('#privatePantry')).toBeHidden()
  await page.locator('#story').fill('天亮前，修好的旧挂钟又走了一圈。')
  await page.locator('#toMood').click()
  await page.locator('#usePrivatePantry').check()
  await expect(page.locator('#tuneParts')).toContainText('鲜橙汁')
  await expect(page.locator('#tuneParts')).toContainText('无糖苏打水')
  const initial = await page.locator('#tuneParts').innerText()
  await expect(page.locator('#hard')).toBeDisabled()
  await page.locator('#toMix').click()
  await page.locator('.bottleTouch').first().click()
  await expect(page.locator('#amounts em').first()).not.toHaveText(/^0 /)
  const before = await page.locator('#amounts').innerText()
  await page.locator('#savedNav').click()
  await page.locator('#leaveShelf').click()
  expect(await page.locator('#amounts').innerText()).toBe(before)
  await cabinet(page)
  await room.getByLabel('鲜橙汁',{exact:true}).uncheck()
  await page.locator('#storePrivatePantry').click()
  await expect(page.locator('#privatePantry')).toBeHidden()
  await expect(page.locator('#tune')).toBeVisible()
  await expect(page.locator('#toMix')).toBeDisabled()
  const depleted = await page.locator('#tuneReason').innerText()
  await cabinet(page)
  await room.getByRole('combobox',{name:'登记项目'}).selectOption('excluded')
  await room.getByLabel('鲜橙汁',{exact:true}).check()
  await room.locator('summary').click()
  await room.getByLabel('牛奶',{exact:true}).check()
  await page.locator('#storePrivatePantry').click()
  await expect(page.locator('#privatePantry')).toBeHidden()
  await page.locator('#usePrivatePantry').uncheck()
  await expect(page.locator('#legacyMode')).toBeDisabled()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  await page.locator('#save').click()
  const row = await page.evaluate(()=>{
    const key = Object.keys(localStorage).find(k=>k.startsWith('red-strings-archive-v2:'))!
    return JSON.parse(localStorage.getItem(key)!)
  })
  expect(row.story).toBeUndefined()
  expect(row.drink.ingredientConstraints).toMatchObject({excluded:['orange'],allergens:['milk']})
  expect(row.drink.ingredients.map((part:{ingredientId:string})=>part.ingredientId)).not.toContain('orange')
  if (process.env.CAPTURE_V07) await writeFile(resolve(dir,'pantry-proof.json'),JSON.stringify({initial,depleted,
    constraints:row.drink.ingredientConstraints,actual:row.drink.ingredients},null,2)+'\n')
})
