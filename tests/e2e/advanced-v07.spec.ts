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

test('the same stocked bottles and chord produce different recipes after editing two saved taste axes',async({page},info)=>{
  await page.goto(url)
  const room = await cabinet(page)
  for (const name of ['薄荷浸液','柠檬汁','原味糖浆','蔓越莓果汁饮','青柠汁','无酒精姜汁汽水'])
    await room.getByRole('checkbox',{name,exact:true}).check()
  await room.locator('summary').click()
  for (const name of ['杯子','量杯','长勺','带盖摇杯']) await room.getByRole('checkbox',{name,exact:true}).check()
  const tastes = async (sweet: string, fresh: string) => {
    await room.getByRole('combobox',{name:'甜度'}).selectOption(sweet)
    await room.getByRole('combobox',{name:'清爽度'}).selectOption(fresh)
    await page.locator('#storePrivatePantry').click()
    await expect(room).toBeHidden()
  }
  await tastes('-1','1')
  await page.locator('#story').fill('天亮前，修好的旧挂钟又走了一圈。')
  await page.locator('#toMood').click()
  await page.locator('#usePrivatePantry').check()
  const chord = await page.locator('#tuneSummary').innerText()
  const first = await page.locator('#tuneParts').innerText()
  await cabinet(page)
  await room.locator('summary').click()
  await tastes('1','-1')
  const second = await page.locator('#tuneParts').innerText()
  expect(await page.locator('#tuneSummary').innerText()).toBe(chord)
  expect(first).toContain('薄荷浸液')
  expect(second).toContain('蔓越莓果汁饮')
  if (process.env.CAPTURE_V07) {
    const dir = resolve('docs/v07/evidence',info.project.name)
    await mkdir(dir,{recursive:true})
    await writeFile(resolve(dir,'taste-proof.json'),JSON.stringify({chord,first,second,
      firstTaste:{sweetness:-1,freshness:1},secondTaste:{sweetness:1,freshness:-1}},null,2)+'\n')
  }
})

test('PNG export honors its own story consent and a new hard exclusion blocks historical remake',async({page})=>{
  const story = '清晨我在桥上捡到一枚蓝色纽扣。'
  await page.addInitScript(()=>{
    const original = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function(...args) {
      if (this.canvas.width === 900) document.dispatchEvent(new CustomEvent('receipt-ink',{detail:args[0]}))
      return original.apply(this,args)
    }
    document.addEventListener('receipt-ink',event=>{
      document.documentElement.dataset.pngText = (document.documentElement.dataset.pngText ?? '') + (event as CustomEvent<string>).detail
    })
  })
  await page.goto(url)
  await page.locator('#story').fill(story)
  await page.locator('#toMood').click()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  const firstName = await page.locator('#ingredients .ingredient span').first().innerText()
  for (const include of [false,true]) {
    if (include) {
      await page.locator('.pngPrivacy summary').click()
      await page.locator('#pngStory').check()
    }
    const download = page.waitForEvent('download')
    await page.locator('#export').click()
    await download
    expect((await page.locator('html').getAttribute('data-png-text'))?.includes(story)).toBe(include)
  }
  await page.locator('#save').click()
  await page.locator('#savedNav').click()
  const pantry = await cabinet(page)
  await pantry.getByRole('combobox',{name:'登记项目'}).selectOption('excluded')
  await pantry.getByRole('checkbox',{name:firstName,exact:true}).check()
  await page.locator('#storePrivatePantry').click()
  await expect(pantry).toBeHidden()
  await page.getByRole('button',{name:'照原方复做'}).click()
  await expect(page.locator('#toast')).toContainText('已排除')
  await expect(page.getByRole('dialog',{name:'照原方复做'})).toHaveCount(0)
  const stored = await page.evaluate(()=>Object.values(localStorage).join(''))
  expect(stored).not.toContain(story)
})
