import { expect, test, type Page } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Entry } from '../../app/src/domain/model'
import { buildAdaptiveSpec } from '../../app/src/domain/mixology/spec'
import { recommend, assess } from '../../app/src/engines/advanced'
import { backupArchive, parseBackup } from '../../app/src/services/storage/archive-format'
import type { SavedDrink } from '../../app/src/services/storage/archive-format'
import { safetyMessage, type BartenderRequest } from '../../app/src/services/ai/protocol'

const evidence = resolve(process.env.CAPTURE_V08 ? 'docs/v08/evidence/scenarios' : 'test-results/connected/evidence')
const origin = 'http://127.0.0.1:5298'
const story = '合成验收：阁楼上的钟停在七点半。'
const noteA = '设备甲记下了黄铜杯沿。', noteB = '设备乙记下了窗前的雨。'

async function card(page: Page) {
  await page.locator('#houseNav').click()
  await page.locator('#memberNav').click()
  await expect(page.locator('#memberRoom')).toBeVisible()
}
async function login(page: Page, alias = 'Amber') {
  await card(page)
  await page.locator('#memberLogin').click()
  await page.locator('#member' + alias).click()
  await expect(page.locator('#memberConfirm')).toBeVisible()
}
async function enable(page: Page) {
  await page.locator('#memberConfirm').click()
  await expect(page.locator('#memberSync')).toBeVisible()
  await page.locator('#memberClose').click()
}
async function session(page: Page) {
  const response = await page.context().request.get(origin+'/api/club/session')
  return {status:response.status(),body:await response.json()}
}
async function records(page: Page) {
  const {body} = await session(page)
  const records = await page.evaluate(async id => {
    const res = await fetch('/api/club/changes?cursor=0',{headers:{'X-Club-Account':id},cache:'no-store'})
    if (!res.ok) throw Error('Synthetic account read failed: '+res.status)
    return (await res.json()).changes
  },body.user.id)
  return records as {kind:string;id:string;version:number;value:SavedDrink|null}[]
}
async function sync(page: Page, close = true) {
  await card(page)
  await page.locator('#memberOpenSync').click()
  await page.locator('#memberSync').click()
  await expect(page.locator('.member-status')).not.toBeEmpty()
  if (close) await page.locator('#memberClose').click()
}
async function writeNote(page: Page, note: string) {
  await page.locator('#savedNav').click()
  await page.getByRole('button',{name:'整理手记'}).click()
  await page.getByLabel('私人题记').fill(note)
  await page.getByRole('button',{name:'保存手记'}).click()
  await expect(page.locator('.archive-note')).toHaveText(note)
}
async function drawCup(page: Page, text: string, keepStory = false) {
  await page.locator('#barNav').click()
  await page.locator('#story').fill(text)
  await page.locator('#toMood').click()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  if (keepStory) await page.locator('#keepStory').check()
  await page.locator('#save').click()
  await expect(page.locator('#save')).toContainText('已收藏')
}

test.beforeAll(async () => {await mkdir(evidence,{recursive:true})})

test('guest merge, two devices, real pantry, offline conflict, deletion and identity isolation', async ({browser}) => {
  const viewport = {width:1100,height:760}
  const make = () => browser.newContext({viewport,baseURL:origin,reducedMotion:'reduce',
    recordVideo:{dir:resolve('test-results/connected/video'),size:{width:880,height:608}}})
  const contextA = await make(), contextB = await make()
  const a = await contextA.newPage(), b = await contextB.newPage()
  const requests: string[] = []
  const snapshots: Record<string, unknown> = {}
  for (const p of [a,b]) p.on('request', req => {
    if (req.method() === 'POST' && req.url().includes('/api/club/')) requests.push(req.postData() ?? '')
  })
  try {
    await a.goto('/?strings=classic')
    await b.goto('/?strings=classic')
    await drawCup(a,story,true)
    const original = await a.evaluate(() => {
      const key = Object.keys(localStorage).find(k => k.startsWith('red-strings-archive-v2:'))!
      return JSON.parse(localStorage.getItem(key)!) as SavedDrink
    })
    expect(original.story).toBe(story)
    await login(a)
    expect(await records(a)).toEqual([])
    expect(requests.join(' ')).not.toContain(story)
    await a.locator('#memberDecline').click()
    expect(await records(a)).toEqual([])
    await a.locator('#memberOpenSync').click()
    await a.locator('#memberPreview').click()
    await a.screenshot({path:resolve(evidence,'merge-preview.png')})
    await enable(a)
    const first = (await records(a)).find(r=>r.kind==='archive')!.value!
    expect(first.drink.ingredients).toEqual(original.drink.ingredients)
    expect(first.drink.id).toBe(original.drink.id)
    expect(first.story).toBeUndefined()
    await login(b)
    await enable(b)
    expect((await session(a)).body.user.id).toBe((await session(b)).body.user.id)
    expect((await session(a)).body.deviceId).not.toBe((await session(b)).body.deviceId)
    await b.locator('#savedNav').click()
    await expect(b.locator('.archive-parts dd')).toHaveText(original.drink.ingredients.map(x=>x.amount+' mL'))
    await b.getByRole('button',{name:'照原方复做'}).click()
    const remake = b.getByRole('dialog',{name:'照原方复做'})
    for (const line of original.drink.ingredients) await expect(remake).toContainText(line.name+'　'+line.amount+' mL')
    await remake.getByRole('button',{name:'关闭'}).click()
    snapshots.formula = {schemaVersion:original.drink.schemaVersion,fromDeviceA:original.drink.ingredients,fromCloud:first.drink.ingredients}

    await b.locator('#barNav').click()
    await b.locator('#story').fill('天亮前，修好的旧挂钟又走了一圈。')
    await b.locator('#toMood').click()
    const unrestricted = await b.locator('#tuneParts').innerText()
    await a.locator('#houseNav').click()
    await a.locator('[data-room="pantry"]').click()
    const room = a.locator('#privatePantry')
    for (const name of ['鲜橙汁','无糖苏打水']) await room.getByLabel(name,{exact:true}).check()
    await room.locator('summary').click()
    for (const name of ['杯子','量杯']) await room.getByLabel(name,{exact:true}).check()
    await room.getByRole('combobox',{name:'甜度'}).selectOption('-1')
    await a.locator('#storePrivatePantry').click()
    await sync(a)
    await sync(b)
    await b.locator('#usePrivatePantry').check()
    await expect(b.locator('#tuneParts')).toContainText('鲜橙汁')
    await expect(b.locator('#tuneParts')).toContainText('无糖苏打水')
    const restricted = await b.locator('#tuneParts').innerText()
    expect(restricted).not.toBe(unrestricted)
    snapshots.pantry = {unrestricted,restricted}
    await b.screenshot({path:resolve(evidence,'device-b-pantry-recipe.png')})

    await contextA.setOffline(true)
    await contextB.setOffline(true)
    await writeNote(a,noteA)
    await writeNote(b,noteB)
    await contextA.setOffline(false)
    await sync(a)
    await contextB.setOffline(false)
    await sync(b,false)
    await expect(b.locator('#memberConflicts')).toContainText(noteA)
    await expect(b.locator('#memberConflicts')).toContainText(noteB)
    snapshots.conflict = await b.locator('#memberConflicts').innerText()
    await b.screenshot({path:resolve(evidence,'offline-recovery-conflict.png')})
    await b.getByRole('button',{name:'保留本机版本'}).click()
    await b.locator('#memberConfirmAction').click()
    await expect(b.locator('#memberConflicts')).toBeEmpty()
    await b.locator('#memberClose').click()
    await sync(a)
    await a.locator('#savedNav').click()
    await expect(a.locator('.archive-note')).toHaveText(noteB)
    a.once('dialog',dialog=>dialog.accept())
    await a.getByRole('button',{name:/删除酒单/}).click()
    await sync(a)
    await sync(b)
    await b.locator('#savedNav').click()
    await expect(b.locator('.archive-empty')).toBeVisible()
    const tombstone = (await records(b)).find(r=>r.id===first.id)!
    expect(tombstone.value).toBeNull()
    snapshots.tombstone = {kind:tombstone.kind,version:tombstone.version,deleted:true}
    expect(requests.join(' ')).not.toContain(story)
    snapshots.storyInAnyRequest = false

    await drawCup(a,'这张合成酒单只属于琥珀。')
    await sync(a)
    await sync(b)
    await b.locator('#savedNav').click()
    await expect(b.locator('.savedItem')).toHaveCount(1)
    const measuredOnB = await b.locator('.archive-parts dd').allTextContents()
    const newCup = (await records(a)).find(r=>r.kind==='archive' && r.value)!
    expect(measuredOnB).toEqual(newCup.value!.drink.ingredients.map(i=>i.amount+' mL'))
    snapshots.memberCup = measuredOnB
    await card(b)
    await b.locator('#memberPrivacy').click()
    await b.locator('#memberDevices').click()
    await b.locator('#memberLogout').click()
    await expect.poll(async ()=>(await session(b)).status).toBe(401)
    await login(b,'Indigo')
    await enable(b)
    await b.locator('#savedNav').click()
    await expect(b.locator('.archive-empty')).toBeVisible()
    expect(await records(b)).toEqual([])
    const privateCachePaths = await b.evaluate(async () => {
      const urls: string[] = []
      for (const cacheName of await caches.keys()) for (const req of await (await caches.open(cacheName)).keys()) urls.push(new URL(req.url).pathname)
      return urls
    })
    expect(privateCachePaths).toContain('/')
    expect(privateCachePaths.filter(p=>p.startsWith('/api/'))).toEqual([])
    snapshots.cachePaths = privateCachePaths
    await drawCup(b,'靛蓝的合成清理样本。')
    await writeNote(b,"O'Brien <em>纸上题记</em>")
    await sync(b)
    await expect(b.locator('.archive-note')).toHaveText("O'Brien <em>纸上题记</em>")
    await expect(b.locator('.archive-note em')).toHaveCount(0)
    const oldId = (await session(b)).body.user.id as string
    expect((await records(b)).some(r=>r.value)).toBe(true)
    await card(b)
    await b.locator('#memberPrivacy').click()
    await b.locator('#memberDevices').click()
    await b.locator('#memberDeleteAccount').click()
    await b.locator('#memberConfirmAction').click()
    await expect.poll(async ()=>(await session(b)).status).toBe(401)
    await login(b,'Indigo')
    expect((await session(b)).body.user.id).not.toBe(oldId)
    expect(await records(b)).toEqual([])
    expect(await b.evaluate(old=>Object.keys(localStorage).filter(k=>k.includes(old)),oldId)).toEqual([])
    snapshots.accountDeleted = {newIdentity:true,oldLocalKeys:0,newCloudRows:0}
    expect((await session(a)).status).toBe(200)
    await writeFile(resolve(evidence,'two-devices.json'),JSON.stringify(snapshots,null,2)+'\n')
  } finally {
    const videos=[a.video()!,b.video()!]
    await Promise.all([contextA.close(),contextB.close()])
    await Promise.all(videos.map((video,i)=>video.saveAs(resolve(evidence,'device-'+(i?'b':'a')+'.webm'))))
  }
})

test('forgetting a habit drops it and previous replies from the next transport request', async ({page}) => {
  const sent: BartenderRequest[] = []
  await page.route('**/api/bartender/status',route=>route.fulfill({json:{provider:'qwen',available:true}}))
  await page.route('**/api/bartender',async route=>{
    sent.push(route.request().postDataJSON())
    await route.fulfill({headers:{'X-Bartender-Source':'qwen'},json:safetyMessage('zh')})
  })
  await page.goto('/?strings=classic')
  const memory = async () => {await card(page); await page.locator('#memberPrivacy').click(); await page.locator('#memberMemory').click()}
  const habit = '本地合成习惯：只用绿色杯垫'
  await memory()
  await page.locator('#memoryHabitText').fill(habit)
  await page.locator('#memoryHabit').check()
  await page.locator('#memberSaveMemory').click()
  await page.locator('#memberClose').click()
  const send = async () => {
    await page.locator('#story').fill('收到了从南方寄来的书。')
    await page.locator('#toMood').click()
    await page.locator('#consentSend').click()
    await expect(page.locator('#talk')).toHaveAttribute('data-state','safety')
  }
  await send()
  expect(sent[0].memory).toEqual({habit})
  await memory()
  await page.locator('#memberEraseMemory').click()
  await page.locator('#memberConfirmAction').click()
  await page.locator('#memberClose').click()
  await send()
  expect(sent[1].memory).toBeUndefined()
  expect(JSON.stringify(sent[1])).not.toContain(habit)
  await writeFile(resolve(evidence,'memory-transport.json'),JSON.stringify({provider:'intercepted local fixture',before:sent[0].memory,after:sent[1].memory ?? null,turnsAfter:sent[1].turns.length},null,2))
})

test('unavailable membership service leaves guest mixing and collection usable', async ({page}) => {
  await page.route('**/api/club/**',r=>r.fulfill({status:503,json:{error:503}}))
  await page.goto('/?strings=classic')
  await card(page)
  await page.locator('#memberLogin').click()
  await expect(page.locator('#memberRetryLogin')).toBeVisible()
  await page.locator('#memberClose').click()
  await drawCup(page,'云端异常时仍留在本机的酒。')
  await page.locator('#savedNav').click()
  await expect(page.locator('.savedItem')).toHaveCount(1)
})

test('a chosen single receipt supplies only authorized memory fields and is forgotten after story withdrawal', async ({page}) => {
  const sent: BartenderRequest[] = []
  let online = false
  await page.route('**/api/bartender/status',r=>r.fulfill({json:{provider:'qwen',available:online}}))
  await page.route('**/api/bartender',async r=>{
    sent.push(r.request().postDataJSON())
    await r.fulfill({headers:{'X-Bartender-Source':'qwen'},json:safetyMessage('zh')})
  })
  await page.goto('/?strings=classic')
  await drawCup(page,story,true)
  online = true
  await page.reload()
  const memoryPage = async () => {
    await card(page);await page.locator('#memberPrivacy').click();await page.locator('#memberMemory').click()
  }
  const send = async () => {
    await page.locator('#story').fill('今晚想留住安静。')
    await page.locator('#toMood').click();await page.locator('#consentSend').click()
    await expect(page.locator('#talk')).toHaveAttribute('data-state','safety')
    await page.locator('#clearTalk').click()
  }
  await send()
  expect(sent[0]).not.toHaveProperty('memory')
  await memoryPage()
  await page.locator('#memoryHistoryId').selectOption({index:1})
  await page.locator('#memoryHistory').check()
  await page.locator('#memberSaveMemory').click();await page.locator('#memberClose').click()
  await send()
  expect(Object.keys(sent[1].memory!.history!).sort()).toEqual(['category','lead','schemaVersion'])
  expect(JSON.stringify(sent[1])).not.toContain(story)
  await memoryPage()
  await page.locator('#memoryStoryId').selectOption({index:1})
  await page.locator('#memoryStory').check()
  await page.locator('#memberSaveMemory').click();await page.locator('#memberClose').click()
  await send()
  expect(sent[2].memory!.story).toBe(story)
  await card(page);await page.locator('#memberPrivacy').click();await page.locator('#memberData').click()
  await page.getByRole('button',{name:'删除私人故事'}).click()
  await page.locator('#memberConfirmAction').click()
  await expect(page.locator('#memberRoom .member-status')).toContainText('已删除')
  await page.locator('#memberClose').click()
  await send()
  expect(sent[3].memory).toEqual(sent[1].memory)
  expect(JSON.stringify(sent[3])).not.toContain(story)
})

test('adaptive snapshots round-trip through backup, two devices, open-label search and a frozen remake', async ({browser}) => {
  // Sealed deterministic fixture. All API reads/writes go through the real local SQLite service.
  const entry: Entry = { key:'spark', alcohol:false, story:'仅在设备甲保留的合成故事 297',
    adaptive:{schemaVersion:'adaptive-1', strings:[
      {id:'a', labelZh:'尚未说尽的歉意', labelEn:'Unspoken remorse', source:'AI', suggestedIntensity:7,
        confirmedIntensity:4, rationale:'仅在对话中出现的解释 297', flavorIntent:['tart','bitter']},
      {id:'b', labelZh:'等候和好', labelEn:'Hope of reconciliation', source:'USER', suggestedIntensity:null,
        confirmedIntensity:8, rationale:'', flavorIntent:['round','sweet']},
    ]} }
  const limits = {excluded:[], allergens:[], adultConfirmed:false}
  const recipe = recommend(entry, {}, limits).candidates[0]
  const actual = recipe.lines.map((l,i) => ({...l, ml:l.ml - (i === 0 ? 1 : 0)}))
  const drink = buildAdaptiveSpec(entry, {}, limits, recipe, actual, assess(recipe, actual, limits, 'receipt'))
  const row: SavedDrink = {id:'two-device-adaptive', createdAt:'2026-11-29T00:00:00.000Z', drink, story:entry.story}
  const a = await browser.newPage({baseURL:origin})
  const b = await browser.newPage({baseURL:origin, viewport:{width:390,height:844}, hasTouch:true, isMobile:true})
  const modelRequests: string[] = [], posts: string[] = []
  for (const page of [a,b]) page.on('request', req => {
    if (req.method() !== 'POST') return
    if (req.url().includes('/api/bartender')) modelRequests.push(req.url())
    if (req.url().includes('/api/club/')) posts.push(req.postData() ?? '')
  })
  try {
    await Promise.all([a.goto('/'), b.goto('/')])
    await a.locator('#savedNav').click()
    await a.getByRole('button',{name:'备份与导入'}).click()
    const drawer = a.getByRole('dialog',{name:'本机收藏备份'})
    await drawer.getByLabel('选择收藏备份文件').setInputFiles({
      name:'adaptive.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(backupArchive([row], true))),
    })
    await drawer.getByLabel('导入备份附带的故事').check()
    await drawer.getByRole('button',{name:'确认导入'}).click()
    await expect(a.locator('.archive-strings')).toContainText('尚未说尽的歉意')
    await login(a,'Indigo')
    await enable(a)
    const cloud = (await records(a)).find(item => item.id === row.id)!.value!
    expect(cloud.drink.confirmedEmotion).toEqual(drink.confirmedEmotion)
    expect(cloud.drink.targetFlavor).toEqual(drink.targetFlavor)
    expect(cloud.drink.ingredients).toEqual(drink.ingredients)
    expect(cloud.drink.id).toBe(drink.id)
    expect(cloud.story).toBeUndefined()

    await login(b,'Indigo')
    await enable(b)
    expect((await session(b)).body.deviceId).not.toBe((await session(a)).body.deviceId)
    await b.reload()
    await b.locator('#savedNav').click()
    await b.getByText('筛选藏单',{exact:true}).click()
    await b.getByLabel('情绪弦',{exact:true}).selectOption('尚未说尽的歉意')
    await b.getByLabel('查找酒名、标签或故事').fill('unspoken remorse')
    await expect(b.locator('.archive-strings li')).toHaveText(['尚未说尽的歉意 · Unspoken remorse　4/10', '等候和好 · Hope of reconciliation　8/10'])
    await expect(b.locator('.archive-parts dd')).toHaveText(drink.ingredients.map(p => p.amount + ' mL'))
    await b.getByRole('button',{name:'照原方复做'}).click()
    const remake = b.getByRole('dialog',{name:'照原方复做'})
    for (const line of drink.steps) await expect(remake).toContainText(line)
    for (const control of await remake.getByRole('checkbox').all()) await control.check()
    await expect(remake.getByRole('status')).toHaveText('原方复做完成。')
    await remake.getByRole('button',{name:'关闭'}).click()
    await b.getByRole('button',{name:'分享酒单'}).click()
    const share = b.getByRole('dialog',{name:'选择分享内容'})
    await share.getByRole('combobox').selectOption('card')
    const cardFile = b.waitForEvent('download')
    await share.getByRole('button',{name:'下载分享文件'}).click()
    const shared = JSON.parse(await readFile((await (await cardFile).path())!, 'utf8'))
    expect(shared.strings).toEqual(drink.confirmedEmotion.strings.map(({labelZh,labelEn,confirmedIntensity,flavorIntent}) =>
      ({labelZh,labelEn,confirmedIntensity,flavorIntent})))
    expect(shared.targetFlavor).toEqual(drink.targetFlavor)
    expect(shared).not.toHaveProperty('story')
    await b.getByRole('button',{name:'备份与导入'}).click()
    const downloaded = b.waitForEvent('download')
    await b.getByRole('button',{name:'下载收藏备份'}).click()
    const path = await (await downloaded).path()
    const restored = parseBackup(await readFile(path!, 'utf8')).find(item => item.id === row.id)!
    expect(restored.drink).toEqual(cloud.drink)
    expect(posts.join(' ')).not.toContain(entry.story)
    expect(posts.join(' ')).not.toContain(entry.adaptive!.strings[0].rationale)
    expect(modelRequests).toEqual([])
    const result = {fixture:'synthetic confirmed strings; local SQLite; two isolated Chromium sessions',
      schemaVersion:drink.schemaVersion, confirmed:restored.drink.confirmedEmotion, target:drink.targetFlavor,
      recommended:drink.recommendedRecipe, actual:restored.drink.ingredients, steps:restored.drink.steps,
      equalDeviceAndCloudRecipeId:true, equalBackupAndRemoteSnapshot:true, recipeModelCalls:modelRequests.length,
      remoteStory:false, remoteRationale:false, remake:'原方复做完成。'}
    await writeFile(resolve(evidence,'adaptive-two-devices.json'), JSON.stringify(result,null,2)+'\n')
  } finally { await Promise.all([a.close(), b.close()]) }
})

test('the public guest card offers local backup and keeps privacy controls available', async ({page}) => {
  await page.route('**/api/club/session?guest=1', route => route.fulfill({json:{guest:true,mode:'guest-only'}}))
  await page.goto('/')
  await card(page)
  await expect(page.getByText(/换设备时可在「我的酒单」备份与导入/)).toBeVisible()
  await expect(page.locator('#memberLogin')).toHaveCount(0)
  await page.locator('#memberPrivacy').click()
  await expect(page.locator('#memberClose')).toBeVisible()
})
