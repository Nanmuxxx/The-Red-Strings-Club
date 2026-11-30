import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { adaptiveStories } from '../fixtures/adaptive-stories'
import { type AdaptiveDrinkSpec, readDrinkSpec } from '../../app/src/domain/mixology/spec'

const shots = resolve('docs/adaptive-validation/evidence/tuning')
const file = pathToFileURL(resolve('dist/portable/index.html')).href

async function capture(page: Page, info: TestInfo, scene: string) {
  await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0) })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  if (process.env.CAPTURE_ADAPTIVE !== '1') return
  await mkdir(shots, {recursive:true})
  await page.screenshot({path:resolve(shots, info.project.name + '-' + scene + '.png'), fullPage:scene !== 'flavor-edit'})
}

// Authored test data enters only via Playwright's isolated HTTP response.
async function modelFixture(page: Page, sample = adaptiveStories[1], malformed = false) {
  let posts = 0
  await page.route('**/api/bartender/status', route => route.fulfill({json:{available:true, provider:'qwen', adaptive:true}}))
  await page.route('**/api/bartender', route => {
    posts++
    expect(route.request().postDataJSON()).toMatchObject({consent:true,schemaVersion:'2.0'})
    return route.fulfill({headers:{'X-Bartender-Source':'qwen'}, json:malformed ? {schemaVersion:'2.0'} : sample.reply})
  })
  await page.goto('/')
  await page.locator('#story').fill(sample.story)
  await page.locator('#toMood').click()
  await expect(page.locator('#consentSend')).toBeVisible()
  expect(posts).toBe(0)
  await page.locator('#consentSend').click()
  return () => posts
}

async function nameOpenSlot(page: Page, index: number, label: string, direction: string) {
  await page.locator('.stringKey').nth(index).click()
  await page.locator('#stringZh').fill(label)
  await page.locator('#intentKeys button[value="' + direction + '"]').click()
  await page.locator('#saveString').click()
  await expect(page.locator('#stringEditor')).not.toBeVisible()
}

test('adaptive story fixture, independent editing, consent, measured receipt and PNG', async ({page}, info) => {
  const sample = adaptiveStories[1]
  const posts = await modelFixture(page)
  await expect(page.locator('#previewStrings')).toContainText('舍不得放手')
  await page.locator('#acceptSuggestion').click()
  await expect(page.locator('.stringKey')).toHaveCount(6)
  const rationale = sample.reply.suggestedEmotionProfile!.strings[0].rationale
  await expect(page.locator('#letterReason')).toBeHidden()
  await expect(page.locator('#suggestedLevel')).toHaveText('9 / 10')
  await expect(page.locator('#expressionLevel')).toHaveText('9 / 10')
  await expect(page.locator('#toMix')).toBeDisabled()
  await expect(page.locator('#tuneParts .tunePart').first()).toBeVisible()
  const initialTaste = await page.locator('#previewFlavor meter').evaluateAll(items => items.map(item => (item as HTMLMeterElement).value))
  await capture(page, info, 'adaptive-fixture')
  await page.locator('#sealStrings').click()
  await expect(page.locator('#toMix')).toBeEnabled()
  await page.locator('#weaker').click()
  await expect(page.locator('#suggestedLevel')).toHaveText('9 / 10')
  await expect(page.locator('#expressionLevel')).toHaveText('8 / 10')
  await expect.poll(() => page.locator('#previewFlavor meter').evaluateAll(items => items.map(item => (item as HTMLMeterElement).value))).not.toEqual(initialTaste)
  await expect(page.locator('#tuneParts .tunePart').first()).toBeVisible()
  await page.locator('#stringDetails > summary').click()
  await expect(page.locator('#letterReason')).toContainText(rationale)
  await capture(page, info, 'expression-detail')
  await expect(page.locator('#toMix')).toBeDisabled()
  await page.locator('#nameString').click()
  await page.locator('#stringZh').fill('听见车门关上的一瞬间想再拉住你的袖口')
  await expect(page.locator('#intentKeys button[value=balanced]')).toHaveAttribute('aria-pressed','true')
  await page.locator('#stringEn').fill('A moment of doubt after hearing the train doors close')
  await page.locator('#intentKeys button[value=tart]').click()
  await expect(page.locator('#intentPreview')).toContainText('明亮酸味')
  await capture(page, info, 'flavor-edit')
  await page.locator('#saveString').click()
  await expect(page.locator('#letterFlavor')).toContainText('明亮酸味')
  await expect(page.locator('#stringFeedback')).toContainText('风味已记为明亮酸味')
  await expect(page.locator('#suggestedLevel')).toContainText('「舍不得放手」 9 / 10')
  await page.locator('.stringKey').nth(1).click()
  await page.locator('#removeString').click()
  await nameOpenSlot(page, 4, '迟来的坦然', 'fresh')
  await capture(page, info, 'edited')
  await page.locator('#sealStrings').click()
  await page.locator('#toMix').click()
  for (const button of await page.locator('.bottleTouch').all()) await button.click()
  await expect(page.locator('#take')).toBeEnabled()
  await page.getByRole('button', {name:/倒出/}).first().click()
  await page.locator('#take').click()
  await expect(page.locator('#chordReceipt')).toContainText('迟来的坦然 5/10')
  await page.locator('#save').click()
  const record = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('red-strings-archive-v2:'))!
    return JSON.parse(localStorage.getItem(key)!)
  })
  const spec = record.drink as AdaptiveDrinkSpec
  expect(readDrinkSpec(spec)).toBe(true)
  expect(spec.schemaVersion).toBe('3.0')
  expect(spec.ingredients[0].amount).toBe(spec.recommendedRecipe[0].ml - 5)
  expect(spec.confirmedEmotion.strings.map(s => [s.labelZh, s.confirmedIntensity, s.flavorIntent])).toEqual([
    ['听见车门关上的一瞬间想再拉住你的袖口',8,['tart']], ['盼再见',5,['fresh']], ['迟来的坦然',5,['fresh']],
  ])
  expect(JSON.stringify(record)).not.toContain(sample.story)
  const download = page.waitForEvent('download')
  await page.locator('#export').click()
  const image = await download
  expect((await readFile((await image.path())!)).subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a')
  if (process.env.CAPTURE_ADAPTIVE === '1' && info.project.name.endsWith('desktop')) await image.saveAs(resolve(shots, 'adaptive-receipt.png'))
  await page.reload()
  await page.locator('#savedNav').click()
  await page.locator('#list button').filter({hasText:'看酒单'}).click()
  await expect(page.locator('#chordReceipt')).toContainText('迟来的坦然')
  expect(posts()).toBe(1)
})

test('reject and restore original suggestions and keep empty positions', async ({page}, info) => {
  await modelFixture(page, adaptiveStories[2])
  await page.locator('#manualTune').click()
  await expect(page.locator('#sealStrings')).toBeDisabled()
  await expect(page.locator('.stringKey').filter({hasText:'空弦'})).toHaveCount(6)
  await page.locator('#restoreStrings').click()
  await expect(page.locator('#letterName')).toContainText('差一点的不甘')
  await page.locator('#rejectStrings').click()
  await expect(page.locator('#stringFeedback')).toContainText('六根弦都已留白')
  await expect(page.locator('#stringReadings')).toBeHidden()
  await capture(page, info, 'rejected')
  await nameOpenSlot(page, 5, '不想定义的夜色', 'round')
  await page.locator('#tuneRange').press('Home')
  await expect(page.locator('#sealStrings')).toBeDisabled()
  await page.locator('#stronger').click()
  await page.locator('#sealStrings').click()
  await expect(page.locator('#toMix')).toBeEnabled()
})

test('malformed provider reply can finish locally with one self-named string', async ({page}) => {
  const calls = await modelFixture(page, adaptiveStories[6], true)
  await page.locator('#useLocal').click()
  await expect(page.locator('#emptyHint')).toContainText('本地手动')
  await nameOpenSlot(page, 0, '悬着的一口气', 'bitter')
  await page.locator('#sealStrings').click()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  await expect(page.locator('#chordReceipt')).toContainText('悬着的一口气')
  expect(calls()).toBe(1)
})

test('disconnected portable can choose Classic or hand-tune an Adaptive receipt', async ({page}, info) => {
  await page.context().setOffline(true)
  await page.goto(file)
  await page.locator('#story').fill(adaptiveStories[1].story)
  await page.locator('#toMood').click()
  await expect(page.locator('.stringKey').first()).toContainText('勇气')
  await capture(page, info, 'classic')
  await page.locator('#edit').click()
  await page.locator('#adaptiveStringsMode').click()
  await page.locator('#toMood').click()
  await expect(page.locator('#emptyHint')).toContainText('本地手动')
  await nameOpenSlot(page, 2, '尚未取名的念头', 'round')
  await page.locator('#sealStrings').click()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  await expect(page.locator('#chordReceipt')).toHaveText('尚未取名的念头 5/10')
})

test('a cancelled adaptive request cannot replace a manually confirmed expression', async ({page}) => {
  await page.route('**/api/bartender/status', route => route.fulfill({json:{available:true,provider:'qwen',adaptive:true}}))
  let release!: () => void
  const delay = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/bartender', async route => {
    await delay
    await route.fulfill({headers:{'X-Bartender-Source':'qwen'},json:adaptiveStories[0].reply}).catch(() => {})
  })
  await page.goto('/')
  await page.locator('#story').fill(adaptiveStories[0].story)
  await page.locator('#toMood').click()
  await page.locator('#consentSend').click()
  await expect(page.locator('#talk')).toHaveAttribute('data-state','waiting')
  await page.locator('#cancelTalk').click()
  await page.locator('#useLocal').click()
  await nameOpenSlot(page,0,'迟疑里的安心','sweet')
  await page.locator('#sealStrings').click()
  release()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  await expect(page.locator('#chordReceipt')).toHaveText('迟疑里的安心 5/10')
})

test('long bilingual names, six strings, keyboard and reduced-motion viewports', async ({page}, info) => {
  await page.goto(file)
  await page.locator('#talkLanguage').click()
  await page.locator('#adaptiveStringsMode').click()
  await page.locator('#manualTune').click()
  for (let i = 0; i < 6; i++) {
    await page.locator('.stringKey').nth(i).click()
    await page.locator('#stringZh').fill('拿起又放下那封信时说不上名字的感受之' + (i+1))
    await page.locator('#stringEn').fill('Remembering the unread letter on the last train home ' + (i+1))
    await page.locator('#saveString').click()
  }
  for (const width of [1440,1024,820,768,430,390,320]) {
    await page.setViewportSize({width,height:844})
    await expect(page.locator('#letterName')).toContainText('Remembering')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(overflow, 'horizontal overflow at ' + width).toBe(false)
    const sizes = await page.locator('#weaker, #stronger, .stringKey').evaluateAll(buttons =>
      buttons.map(button => Math.min(button.getBoundingClientRect().width, button.getBoundingClientRect().height)))
    expect(Math.min(...sizes), 'usable string and step controls at '+width).toBeGreaterThanOrEqual(44)
  }
  await page.locator('#nameString').click()
  await expect(page.locator('#stringZh')).toBeFocused()
  await page.locator('#stringEditor').press('Escape')
  await expect(page.locator('#nameString')).toBeFocused()
  await page.locator('#tuneRange').press('ArrowRight')
  await expect(page.locator('#levelNumber')).toHaveText('6 / 10')
  if (info.project.name.endsWith('mobile')) await capture(page, info, '320-long-en')
})

test('the review URL opens adaptive by hand with zero quota and sends no story', async ({page}) => {
  const posted: string[] = []
  page.on('request', request => { if (request.method() === 'POST') posted.push(request.url()) })
  await page.route('**/api/bartender/status', route => route.fulfill({json:{available:false,provider:null}}))
  await page.goto('/?strings=adaptive')
  await expect(page.locator('#adaptiveStringsMode')).toHaveAttribute('aria-pressed','true')
  await page.locator('#story').fill('晚班结束后我走过一盏亮灯。')
  await page.locator('#toMood').click()
  await expect(page.locator('#emptyHint')).toContainText('本地手动')
  expect(posted).toEqual([])
})

test('a named cocktail previews before sealing and keeps the story the guest saved', async ({page}, info) => {
  const source = adaptiveStories[0]
  const cupDedication = {name:'散场的晚灯', inscription:'留住这一晚。', dialogue:'让灯再亮一会儿。'}
  const named = {...source, reply:{...source.reply, cupDedication}}
  const posts = await modelFixture(page, named)
  await page.locator('#acceptSuggestion').click()
  await expect(page.locator('#tuneCupName')).toHaveText(cupDedication.name)
  await page.locator('#hard').click()
  await page.locator('#ageConfirm').click()
  await expect(page.locator('#tuneParts')).toContainText('25 mL')
  await page.locator('#tuneRange').press('Home')
  await expect(page.locator('#tuneCupName')).toHaveText(cupDedication.name)
  await expect(page.locator('#toMix')).toBeDisabled()
  if (process.env.CAPTURE_COCKTAIL === '1') {
    await mkdir('output/playwright/cocktails', {recursive:true})
    await page.screenshot({path:'output/playwright/cocktails/' + info.project.name + '-tuning.png', fullPage:true})
  }
  await page.locator('#sealStrings').click()
  await page.locator('#toMix').click()
  await expect(page.locator('#mixSpeech')).toContainText(cupDedication.name)
  await page.locator('#standard').click()
  await expect(page.locator('#drinkName')).toHaveText(cupDedication.name)
  await page.locator('#keepStory').check()
  await page.locator('#save').click()
  await page.reload()
  await page.locator('#savedNav').click()
  await page.getByRole('button', {name:'确认年龄并看酒单'}).click()
  await page.locator('#ageConfirm').click()
  await expect(page.locator('.archive-story')).toContainText(source.story)
  await expect(page.locator('#list')).toContainText(cupDedication.name)
  expect(posts()).toBe(1)
})


test('opened tasting notes follow edits and preserve hand-picked tastes when adding a translation', async ({page}) => {
  await modelFixture(page)
  await page.locator('#acceptSuggestion').click()
  const notes = page.locator('#formulaNotes')
  await expect(notes).not.toHaveAttribute('open', '')
  await notes.locator('summary').click()
  await expect(notes).toContainText('「舍不得放手」占本次弦强的 43%')
  const before = await page.locator('#previewFlavor meter').evaluateAll(els => els.map(el => (el as HTMLMeterElement).value))
  await page.locator('#tuneRange').press('Home')
  await expect(notes).toHaveAttribute('open', '')
  await expect(notes).toContainText('「舍不得放手」已静音')
  const after = await page.locator('#previewFlavor meter').evaluateAll(els => els.map(el => (el as HTMLMeterElement).value))
  const labels = ['酸度','甜度','苦度','辛香','清爽度','醇厚度']
  const axis = labels.map((_,i)=>i).sort((a,b)=>Math.abs(before[b]-after[b])-Math.abs(before[a]-after[a]))[0]
  await expect(notes.locator('.tuningChange')).toContainText(labels[axis]+' '+before[axis]+'→'+after[axis])
  await expect(page.locator('#previewFlavor label b')).toHaveText(after.map(String))
  await page.locator('#nameString').click()
  await page.locator('#intentKeys button[value="balanced"]').click()
  await page.locator('#intentKeys button[value="spiced"]').click()
  await page.locator('#stringEn').fill('Reluctance to let go')
  await expect(page.locator('#intentKeys button[value="spiced"]')).toHaveAttribute('aria-pressed','true')
  await page.locator('#saveString').click()
  await page.locator('#stringDetails summary').click()
  await expect(page.locator('#letterFlavor')).toContainText('温热辛香')
})


test('a pantry with no usable ingredients still shows the expressed target', async ({page}) => {
  await modelFixture(page)
  await page.locator('#acceptSuggestion').click()
  const before = await page.locator('#previewFlavor label b').allTextContents()
  await page.locator('#openPantry').click()
  await page.locator('#limitPantry').check()
  await page.locator('#applyPantry').click()
  await expect(page.locator('#tuneRecipe')).toHaveText('这杯暂时调不成')
  await expect(page.locator('#tuneParts')).toBeEmpty()
  await expect(page.locator('#previewFlavor label b')).toHaveText(before)
  await page.locator('#weaker').click()
  await expect(page.locator('#previewFlavor label b')).not.toHaveText(before)
  await page.locator('#sealStrings').click()
  await expect(page.locator('#toMix')).toBeDisabled()
})

test('an invitation contributes only after the guest plays it', async ({page}, info) => {
  const sample = structuredClone(adaptiveStories[2])
  const invitation = sample.reply.suggestedEmotionProfile!.strings[1]
  invitation.stance = 'possible'
  sample.reply.observedEmotions = ['不甘', '想重来']
  await modelFixture(page, sample)
  await expect(page.locator('#previewStrings')).toContainText('待试拨')
  await page.locator('#acceptSuggestion').click()
  const meters = () => page.locator('#previewFlavor meter').evaluateAll(items => items.map(item => (item as HTMLMeterElement).value))
  const prior = await meters()
  await page.locator('.stringKey').nth(1).click()
  await expect(page.locator('#expressionLevel')).toHaveText('0 / 10')
  await expect(page.locator('#tryString')).toBeVisible()
  await page.locator('#stringDetails summary').click()
  await expect(page.locator('#letterReason')).toContainText(invitation.rationale)
  if (process.env.CAPTURE_LAYERS === '1') {
    const dir = resolve('docs/polyphonic-strings')
    await mkdir(dir, {recursive:true})
    await page.screenshot({path:resolve(dir, info.project.name + '-invitation.png'), fullPage:true})
  }
  await page.locator('#tryString').click()
  await expect(page.locator('#expressionLevel')).toHaveText('7 / 10')
  expect(await meters()).not.toEqual(prior)
  await page.locator('#tuneRange').press('Home')
  expect(await meters()).toEqual(prior)
  await page.locator('#sealStrings').click()
  await page.locator('#toMix').click()
  await page.locator('#standard').click()
  await expect(page.locator('#chordReceipt')).not.toContainText(invitation.labelZh)
  await page.locator('#save').click()
  const record = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('red-strings-archive-v2:'))!
    return JSON.parse(localStorage.getItem(key)!)
  })
  expect(readDrinkSpec(record.drink)).toBe(true)
  expect(record.drink.confirmedEmotion.strings).toHaveLength(2)
})

test('exploring an unspoken layer adds only the word the guest chooses', async ({page}) => {
  const posts = await modelFixture(page, adaptiveStories[2])
  await page.locator('#acceptSuggestion').click()
  await page.locator('#exploreString').click()
  await page.locator('#exploreAngles').getByText('我和别人').click()
  await page.locator('#exploreWords').getByText('嫉妒', {exact:true}).click()
  await expect(page.locator('#stringZh')).toHaveValue('嫉妒')
  await page.locator('#cancelString').click()
  await expect(page.locator('.stringKey').nth(3)).toContainText('空弦')
  await page.locator('#exploreString').click()
  await page.locator('#exploreAngles').getByText('回头看自己').click()
  await page.locator('#exploreWords').getByText('自责').click()
  await page.locator('#saveString').click()
  await expect(page.locator('#letterName')).toHaveText('自责')
  await expect(page.locator('#expressionLevel')).toHaveText('5 / 10')
  await expect(page.locator('#observedReading')).toBeHidden()
  expect(posts()).toBe(1)
})

test('a guest can add missing context explicitly and recover the first strings on failure', async ({page}) => {
  const first = adaptiveStories[2]
  const next = adaptiveStories[1]
  const turns: {role:string; text:string}[][] = []
  await page.route('**/api/bartender/status', route => route.fulfill({
    headers:{'X-Bartender-Layers':'1'}, json:{available:true,provider:'qwen',adaptive:true},
  }))
  await page.route('**/api/bartender', route => {
    turns.push(route.request().postDataJSON().turns)
    if (turns.length === 2) return route.fulfill({status:503,json:{error:'provider'}})
    return route.fulfill({headers:{'X-Bartender-Source':'qwen'}, json:turns.length === 1 ? first.reply : next.reply})
  })
  await page.goto('/')
  await page.locator('#story').fill(first.story)
  await page.locator('#toMood').click()
  await page.locator('#consentSend').click()
  const more = page.getByRole('button',{name:'还有一层，我想补一句'})
  const earlier = page.getByRole('button',{name:'沿用刚才那组弦'})
  await more.click()
  await earlier.click()
  await expect(page.locator('#previewStrings')).toContainText('差一点的不甘')
  expect(turns).toHaveLength(1)
  const detail = '我也真心替朋友高兴。'
  await more.click()
  await page.locator('#story').fill(detail)
  await page.getByRole('button',{name:'把补充发给千问'}).click()
  await earlier.click()
  await expect(page.locator('#previewStrings')).toContainText('差一点的不甘')
  await more.click()
  await page.locator('#story').fill(detail)
  await page.locator('#toMood').click()
  await expect(page.locator('#previewStrings')).toContainText('舍不得放手')
  expect(turns).toHaveLength(3)
  expect(turns[1]).toEqual([
    {role:'user',text:first.story}, {role:'isack',text:expect.stringContaining('漏听')}, {role:'user',text:detail},
  ])
  expect(turns[2]).toEqual(turns[1])
  await page.locator('#acceptSuggestion').click()
  await expect(page.locator('#letterName')).toContainText('舍不得放手')
})
