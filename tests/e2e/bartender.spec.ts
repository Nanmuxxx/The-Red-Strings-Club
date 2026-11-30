import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { BartenderReply, BartenderRequest } from '../../app/src/services/ai/protocol'
import ordinarySample from '../../docs/qa/isack/live/ordinary/sample.json' with { type: 'json' }
import { parseReply } from '../../app/src/services/ai/protocol'
import { adaptiveStories } from '../fixtures/adaptive-stories'
import { serveAndCollect } from '../support/serve-drink'

const story = '我把修好的收音机还给外婆。她没说话，把天线朝我这边挪了挪。'
const response: BartenderReply = {
  schemaVersion: '1.0', dialogue: '天线只挪了一点，你倒是一直记得。',
  conversationState: 'suggest', storySummary: '外婆挪动天线的一刻。',
  observedEmotions: ['亲近'], suggestedEmotionProfile: { source: 'suggested', lead: 'warm', levels: [0, 0, 8, 0, 2, 0] },
  suggestionReason: '亲近占八格，留两格给你想记住的那一幕。', clarificationQuestion: null,
  readyForTuning: true, optionalChoices: [],
}
const question: BartenderReply = {
  ...response, dialogue: '你把那台机器修好了。还有什么想留下？', conversationState: 'clarify',
  clarificationQuestion: '此刻想留住的是声音，还是她挪天线的动作？',
  readyForTuning: false, suggestedEmotionProfile: null, suggestionReason: '', optionalChoices: [],
}
async function setup(page: Page, handle: (payload: BartenderRequest, n: number) => Promise<BartenderReply | null>) {
  const sent: BartenderRequest[] = []
  await page.route('**/api/bartender/status', route => route.fulfill({ json: { available: true, provider: 'qwen' } }))
  await page.route('**/api/bartender', async route => {
    const body = route.request().postDataJSON() as BartenderRequest
    sent.push(body)
    const reply = await handle(body, sent.length)
    if (reply) await route.fulfill({ json: reply, headers: { 'X-Bartender-Source': 'qwen' } })
    else await route.abort('failed')
  })
  await page.goto('/?strings=classic')
  await page.locator('#story').fill(story)
  await page.locator('#toMood').click()
  await expect(page.locator('#consentSend')).toBeVisible()
  expect(sent).toHaveLength(0)
  return sent
}
async function evidence(page: Page, info: TestInfo, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  if (process.env.CAPTURE_ISACK !== '1') return
  const dir = resolve('docs/qa/isack')
  await mkdir(dir, { recursive: true })
  await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0) })
  await page.screenshot({ path: resolve(dir, info.project.name + '-' + name + '.png'), fullPage: true, animations: 'disabled',
    style: 'footer::after { content: "验收截图 · 合成响应 / TEST FIXTURE"; display: block; font: 12px sans-serif; color: #e4d4bd; }',
  })
}

test('fixture · consent, two turns, accepting a chord, measured cup, private archive and PNG', async ({ page }, info) => {
  const sent = await setup(page, async (_, n) => n === 1 ? question : response)
  await evidence(page, info, 'consent')
  await page.locator('#consentSend').click()
  await expect(page.locator('#talk')).toHaveAttribute('data-state', 'clarify')
  await expect(page.locator('#line')).toContainText(question.clarificationQuestion!)
  expect(sent[0].turns).toEqual([{ role: 'user', text: story }])
  const answer = '她把天线挪过来的那个动作。'
  await page.locator('#story').fill(answer)
  await page.locator('#toMood').click()
  await expect(page.locator('#suggestionPreview')).toBeVisible()
  await expect(page.locator('#aiMode')).toHaveAttribute('data-mode', 'online')
  expect(sent.map(r => r.consent)).toEqual([true, true])
  expect(sent[1].turns.map(turn => turn.role)).toEqual(['user', 'isack', 'user'])
  expect(sent[1].turns[1].text).toBe('你把那台机器修好了。 ' + question.clarificationQuestion!)
  expect(sent[1].turns[2].text).toBe(answer)
  await evidence(page, info, 'suggestion-fixture')
  await page.locator('#acceptSuggestion').click()
  await expect(page.locator('#tuneSummary')).toContainText('80%')
  const spec = await serveAndCollect(page, story)
  expect(spec.confirmedEmotion.levels).toEqual([0, 0, 8, 0, 2, 0])
  expect(JSON.stringify(spec)).not.toContain(answer)
})

test('fixture · covered request and accepted reply drive different Isack poses', async ({page}) => {
  let deliver!: (value: BartenderReply) => void
  const waiting = new Promise<BartenderReply>(resolve => { deliver = resolve })
  const posted = await setup(page, async () => waiting)
  await page.clock.install()
  await page.locator('#consentSend').click()
  await expect.poll(() => posted.length).toBe(1)
  await expect(page.locator('html')).toHaveAttribute('data-isack-pose','thinking')
  await expect(page.locator('#aiMode')).toHaveText('等待千问回应')
  await expect(page.locator('#line')).toHaveText('Isack 正在读你的故事。')
  await page.clock.fastForward(5100)
  await expect(page.locator('#line')).toContainText('还在等回音')
  await expect(page.locator('#manualTune')).toBeEnabled()
  deliver(response)
  await expect(page.locator('#suggestionPreview')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-isack-pose','speaking')
  await page.locator('#acceptSuggestion').click()
  await expect(page.locator('#tune')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-isack-pose','listening')
})

test('fixture · decline a cloud transfer and play locally', async ({ page }) => {
  const sent = await setup(page, async () => response)
  await page.locator('#consentLocal').click()
  await expect(page.locator('#tune')).toBeVisible()
  expect(sent).toEqual([])
})

test('fixture · separated text rendering, reject the suggestion and choose all six values manually', async ({ page }) => {
  await setup(page, async () => ({ ...response, dialogue: '<b>那台收音机还响着。</b>' }))
  await page.locator('#consentSend').click()
  await expect(page.locator('#line')).toContainText('<b>')
  await expect(page.locator('#line b')).toHaveCount(0)
  await page.locator('#manualTune').click()
  await expect(page.locator('#toMix')).toBeDisabled()
  await page.locator('#stringKeys button').nth(5).click()
  await page.locator('#stronger').click()
  await page.locator('#legacyMode').click()
  await expect(page.locator('#tuneRecipe')).toHaveText('沿河吹风')
})

test('fixture · network failure permits retry or manual tuning', async ({ page }, info) => {
  const sent = await setup(page, async (_, n) => n === 1 ? null : response)
  await page.locator('#consentSend').click()
  await expect(page.locator('#aiMode')).toHaveAttribute('data-mode', 'fallback')
  await expect(page.locator('#manualTune')).toBeVisible()
  await evidence(page, info, 'fallback-fixture')
  await page.locator('#retryTalk').click()
  await expect(page.locator('#suggestionPreview')).toBeVisible()
  expect(sent).toHaveLength(2)
  expect(sent[1].turns).toEqual(sent[0].turns)
})

test('a failed opening probe can recover before consent and a busy bartender can retry the same story', async ({page}) => {
  let probes = 0
  const sent: BartenderRequest[] = []
  await page.route('**/api/bartender/status', route => ++probes === 1
    ? route.abort('failed') : route.fulfill({json:{available:true,provider:'qwen'}}))
  await page.route('**/api/bartender', route => {
    sent.push(route.request().postDataJSON())
    return sent.length === 1 ? route.fulfill({status:429,json:{error:{code:'rate_limited'}}})
      : route.fulfill({headers:{'X-Bartender-Source':'qwen'},json:response})
  })
  await page.goto('/?strings=classic')
  await page.locator('#story').fill(story)
  await page.locator('#toMood').click()
  await expect(page.locator('#consentSend')).toBeVisible()
  expect(probes).toBe(2)
  expect(sent).toHaveLength(0)
  await page.locator('#consentSend').click()
  await expect(page.locator('#line')).toContainText('请求较多')
  await expect(page.locator('#aiMode')).toHaveText('等待重试')
  await page.locator('#retryTalk').click()
  await expect(page.locator('#suggestionPreview')).toBeVisible()
  expect(sent.map(r => r.turns)).toEqual(Array(2).fill([{role:'user',text:story}]))
})

test('fixture · cancel before a late response and clear the current session', async ({ page }) => {
  // Deliver the response even after cancellation to exercise the generation guard.
  await page.addInitScript(() => {
    const fetchNormally = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      if (input === '/api/bartender') {
        const received = await fetchNormally(input, { ...init, signal: undefined })
        document.documentElement.dataset.lateReply = 'delivered'
        return received
      }
      return fetchNormally(input, init)
    }
  })
  let finish!: (value: BartenderReply) => void
  const late = new Promise<BartenderReply>(resolve => { finish = resolve })
  const sent = await setup(page, async () => late)
  await page.locator('#consentSend').click()
  await expect.poll(() => sent.length).toBe(1)
  await page.locator('#cancelTalk').click()
  await page.locator('#clearTalk').click()
  finish(response)
  await expect(page.locator('html')).toHaveAttribute('data-late-reply', 'delivered')
  await expect(page.locator('#story')).toHaveValue('')
  await expect(page.locator('#talk')).toHaveAttribute('data-state', 'opening')
  await expect(page.locator('#suggestionPreview')).toBeHidden()
  await page.locator('#manualTune').click()
  await expect(page.locator('#tune')).toBeVisible()
  await expect(page.locator('#toMix')).toBeDisabled()
})

test('fixture · immediate danger stays on a support response locally', async ({ page }) => {
  const posts: string[] = []
  await page.route('**/api/bartender/status', route => route.fulfill({ json: { available: true, provider: 'qwen' } }))
  await page.route('**/api/bartender', route => { posts.push(route.request().url()); return route.abort() })
  await page.goto('/')
  await page.locator('#story').fill('我现在想自杀。')
  await page.locator('#toMood').click()
  await expect(page.locator('#talk')).toHaveAttribute('data-state', 'safety')
  await expect(page.locator('#manualTune')).toBeHidden()
  expect(posts).toEqual([])
})

test('fixture · switch to English between turns, keep the story and edit the candidate', async ({ page }) => {
  const sent = await setup(page, async (_, n) => n === 1 ? question : {
    ...response, dialogue: 'There’s still music in that small gesture.',
    suggestionReason: 'You chose the moment she nudged the antenna toward you.',
  })
  await page.locator('#consentSend').click()
  await expect(page.locator('#talk')).toHaveAttribute('data-state', 'clarify')
  await page.locator('#talkLanguage').click()
  await page.locator('#story').fill('I want to remember how close she felt.')
  await page.locator('#toMood').click()
  await expect(page.locator('#previewStrings')).toContainText('Closeness')
  expect(sent[1].language).toBe('en')
  expect(sent[1].turns[0].text).toBe(story)
  await page.locator('#acceptSuggestion').click()
  await page.locator('#stringKeys button').nth(5).click()
  await page.locator('#tuneRange').press('End')
  const final = await serveAndCollect(page, story)
  expect(final.confirmedEmotion.lead).toBe('fresh')
  expect(final.confirmedEmotion.levels).toEqual([0, 0, 8, 0, 2, 10])
})

test('fixture · malformed online output leaves a complete local route', async ({ page }) => {
  await setup(page, async () => ({ ...response, readyForTuning: false }))
  await page.locator('#consentSend').click()
  await expect(page.locator('#aiMode')).toHaveAttribute('data-mode', 'fallback')
  await page.locator('#useLocal').click()
  await serveAndCollect(page, story)
})

test('fixture · consent and long replies fit a shortened touch viewport, typewriter can be finished', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 430 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const long = '你说后来又回头看了一眼。'.repeat(24)
  await setup(page, async () => ({ ...question, dialogue: long }))
  await page.locator('#consentSend').click()
  await expect(page.locator('#talk')).toHaveAttribute('data-state', 'clarify')
  await page.locator('#speech').click()
  await expect(page.locator('#line')).toContainText(long)
  await page.locator('#story').focus()
  await expect(page.locator('#story')).toBeFocused()
  await page.locator('#story').fill('今天没发生什么，我只想听听风。')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  await page.locator('#manualTune').click()
  await expect(page.locator('#tune')).toBeVisible()
})

test('recorded Qwen reply · suggestion shows a statement and offers the knobs', async ({ page }) => {
  const captured = parseReply(ordinarySample.replies.at(-1))
  await setup(page, async () => captured)
  await page.locator('#consentSend').click()
  await expect(page.locator('#suggestionPreview')).toBeVisible()
  await expect(page.locator('#line')).toHaveText('You noticed the shadow move while you were still there.')
  await page.locator('#acceptSuggestion').click()
  await expect(page.locator('#tune')).toBeVisible()
})

test('authored A–G · capable server defaults to adaptive, consent precedes every distinct preview', async ({ page }) => {
  await page.route('**/api/bartender/status', route => route.fulfill({
    headers: {'X-Bartender-Strings': 'adaptive-1'}, json: {available: true, provider: 'qwen'},
  }))
  const sent: BartenderRequest[] = []
  await page.route('**/api/bartender', async route => {
    const body = route.request().postDataJSON() as BartenderRequest
    sent.push(body)
    const sample = adaptiveStories.find(item => item.story === body.turns[0].text)
    await route.fulfill({headers: {'X-Bartender-Source': 'qwen'}, json: sample?.reply ?? {}})
  })
  await page.goto('/')
  await expect(page.locator('#adaptiveStringsMode')).toHaveAttribute('aria-pressed', 'true')
  for (const [index, sample] of adaptiveStories.entries()) {
    await page.locator('#story').fill(sample.story)
    await page.locator('#toMood').click()
    await expect(page.locator('#consentSend')).toBeVisible()
    expect(sent).toHaveLength(index)
    await page.locator('#consentSend').click()
    await expect(page.locator('#observedFeelings')).toHaveText('故事里可能有' + sample.reply.observedEmotions.join('、'))
    await expect(page.locator('#acceptSuggestion')).toContainText('想表达的弦')
    const labels = sample.reply.suggestedEmotionProfile!.strings.map(row => row.labelZh)
    const preview = page.locator('#previewStrings .previewString')
    await expect(preview).toHaveCount(labels.length)
    await expect(preview).toContainText(labels)
    expect(sent[index]).toMatchObject({schemaVersion:'2.0', consent:true, turns:[{role:'user', text:sample.story}]})
    expect(sent[index]).not.toHaveProperty('memory')
    await page.locator('#clearTalk').click()
    await expect(preview).toHaveCount(0)
  }
})

test('fresh guest opens Web story strings without a budget, can start locally and chooses Classic explicitly', async ({page}) => {
  const posts: string[] = []
  const errors: string[] = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('request', request => { if (request.method() === 'POST') posts.push(request.url()) })
  await page.route('**/api/bartender/status', route => route.fulfill({json:{available:false,provider:null}}))
  const guestProbe = page.waitForResponse(r => r.url().includes('/api/club/session?guest=1'))
  await page.goto('/')
  expect((await guestProbe).status()).toBe(200)
  await expect(page.locator('#adaptiveStringsMode')).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('#aiMode')).toHaveText('本地 · 手动定弦')
  await page.locator('#story').fill('我沿着河岸走了很久。')
  await page.locator('#toMood').click()
  await expect(page.locator('#tune')).toBeVisible()
  await expect(page.locator('#legacyMode')).toBeHidden()
  await expect(page.locator('#sealStrings')).toBeVisible()
  expect(posts).toEqual([])
  expect(errors).toEqual([])

  await page.goto('/')
  await page.locator('#classicStringsMode').click()
  await page.locator('#story').fill('我沿着河岸走了很久。')
  await page.getByRole('button', {name:'本地快速起音'}).click()
  await expect(page.locator('#legacyMode')).toBeVisible()
  await expect(page.locator('#toMix')).toBeEnabled()
  expect(posts).toEqual([])
})

test('unreachable Web bartender offers local story strings without changing the guest’s instrument', async ({page}) => {
  const posts: string[] = []
  page.on('request', r => { if (r.method() === 'POST') posts.push(r.url()) })
  await page.route('**/api/bartender/status', route => route.abort('internetdisconnected'))
  await page.goto('/')
  await page.locator('#story').fill('车站的灯亮了一整晚。')
  await page.locator('#toMood').click()
  await expect(page.locator('#talk')).toHaveAttribute('data-state','failed')
  await expect(page.locator('#aiMode')).toHaveAttribute('data-mode','fallback')
  await page.locator('#useLocal').click()
  await expect(page.locator('#sealStrings')).toBeVisible()
  await expect(page.locator('#legacyMode')).toBeHidden()
  expect(posts).toEqual([])
})
