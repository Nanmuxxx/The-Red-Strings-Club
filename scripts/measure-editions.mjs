import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { testHost } from '../tests/editions/test-host.ts'

// Measure a first visit with no prior playback permission or trusted input.
const browser = await chromium.launch({args:['--autoplay-policy=document-user-activation-required']})
const samples = []
try {
  for (const width of [1440, 390]) for (const edition of ['portable','web']) {
    const host = await testHost(edition)
    try {
      for (let run = 1; run <= 3; run++) {
        const context = await browser.newContext({viewport:{width,height:width===1440?900:844}, isMobile:width===390, hasTouch:width===390})
        await context.addInitScript(() => {
          function trySpeech() {
            const button = document.getElementById('speech')
            if (button?.onclick) {
              button.click()
              if (document.getElementById('line')?.textContent.includes('坐吧')) {
                performance.mark('first-confirmed-action')
                return
              }
            }
            requestAnimationFrame(trySpeech)
          }
          requestAnimationFrame(trySpeech)
        })
        for (const mode of ['cold','warm']) {
          const page = await context.newPage()
          await page.goto(host.url)
          await page.waitForFunction(() => performance.getEntriesByName('first-confirmed-action').length)
          if (edition === 'web') await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
          await page.evaluate(() => document.fonts.ready.then(() => true))
          await page.waitForLoadState('networkidle')
          const firstActionMs = await page.evaluate(() => performance.getEntriesByName('first-confirmed-action')[0].startTime)
          const requests = host.take()
          assert(!requests.some(r => r.path.endsWith('.m4a')), 'a blocked first visit must defer the score')
          const encodedBodyBytes = requests.reduce((n,r)=>n+r.bytes,0)
          if (edition === 'web') {
            assert(!requests.some(r => r.path.includes('/fusion-zh-hans-')), 'extended font must be deferred')
            assert(encodedBodyBytes <= 1500 * 1024, 'Web exceeds the original transfer warning budget')
          }
          samples.push({edition,width,run,mode,firstActionMs,encodedBodyBytes,requests})
          await page.close()
        }
        await context.close()
      }
    } finally { await host.close() }
  }
} finally { await browser.close() }
const summary = []
for (const edition of ['portable','web']) for (const width of [1440,390]) for (const mode of ['cold','warm']) {
  const group = samples.filter(s => s.edition === edition && s.width === width && s.mode === mode)
  const median = field => group.map(s => s[field]).sort((a,b)=>a-b)[1]
  summary.push({edition,width,mode,encodedBodyBytes:median('encodedBodyBytes'),firstActionMs:Math.round(median('firstActionMs'))})
}
await mkdir('test-results/editions',{recursive:true})
await writeFile('test-results/editions/performance.json',JSON.stringify({browser:browser.version(),summary,samples},null,2)+'\n')
console.table(summary)
