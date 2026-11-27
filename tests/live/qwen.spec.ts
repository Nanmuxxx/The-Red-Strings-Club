import { expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseReply, type BartenderReply } from '../../app/src/services/ai/protocol'
import { serveAndCollect } from '../support/serve-drink'

// Authored fiction. Never read a user's draft, local archive, key or story file here.
const cases = [
  { id: 'encore', story: '闭幕的灯都关了，我还攥着号码布，有点高兴，也突然不知道往哪走。', wish: '想留下走下赛场、终于可以慢慢呼吸的那段路。' },
  { id: 'platform', story: '绿皮车开走以后，手里还剩她塞进来的两只橘子。我把一只放回空椅子上。', wish: '想留下那点熟悉的亲近。' },
  { id: 'admission', story: '我读完入学邮件，先在地图上放大了新校区旁边的旧书店。还没告诉室友。', wish: '想记住对陌生街区的好奇，也有一点高兴。' },
]
for (const example of cases) {
  test('authorized Qwen · ' + example.id, async ({ page, request }) => {
    const status = await request.get('/api/bartender/status')
    expect(await status.json(), 'Start this project on port 5183 with an authorized Qwen configuration').toEqual({ available: true, provider: 'qwen' })
    await page.goto('/')
    await page.locator('#story').fill(example.story)
    await page.locator('#toMood').click()
    const replies: BartenderReply[] = []
    for (let i = 0; i < 4; i++) {
      const received = page.waitForResponse(r => r.url().endsWith('/api/bartender') && r.request().method() === 'POST', { timeout: 60_000 })
      if (i > 0) await page.locator('#story').fill(example.wish)
      await page.locator(i === 0 ? '#consentSend' : '#toMood').click()
      const http = await received
      expect(http.ok(), 'A local fallback cannot pass live acceptance').toBe(true)
      expect(http.headers()['x-bartender-source']).toBe('qwen')
      const reply = parseReply(await http.json())
      replies.push(reply)
      if (reply.conversationState === 'suggest') break
      expect(reply.conversationState).toBe('clarify')
      await expect(page.locator('#talk')).toHaveAttribute('data-state', 'clarify')
    }
    const final = replies.at(-1)!
    expect(final.readyForTuning).toBe(true)
    const dir = resolve('output/playwright/live', example.id)
    await mkdir(dir, { recursive: true })
    await page.screenshot({ path: resolve(dir, 'suggestion.png'), fullPage: true })
    await page.locator('#acceptSuggestion').click()
    const spec = await serveAndCollect(page, example.story)
    expect(spec.confirmedEmotion.levels).toEqual(final.suggestedEmotionProfile!.levels)
    await writeFile(resolve(dir, 'sample.json'), JSON.stringify({
      source: 'qwen-live', capturedAt: new Date().toISOString(), fictionalCase: example, replies, finalDrink: spec,
    }, null, 2))
  })
}
