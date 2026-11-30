// Run against a local Web build. The script uses synthetic input and never invokes a model.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:5299/')
assert(['localhost', '127.0.0.1'].includes(base.hostname), 'Use an isolated local build')
const out = resolve(process.argv[3] ?? 'test-results/v09-quality')
await mkdir(out, {recursive:true})
const browser = await chromium.launch()
const rows = []
try {
  for (const [width,height] of [[320,568],[390,844],[430,932],[768,1024],[1024,768],[1440,900]]) {
    const touch = width <= 768
    const context = await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,serviceWorkers:'block'})
    const page = await context.newPage()
    const errors = []
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/api/bartender**',route => {
      if (route.request().method() !== 'GET') errors.push('unexpected model submission')
      return route.fulfill({json:{available:false,provider:null}})
    })
    const cdp = await context.newCDPSession(page)
    await cdp.send('Performance.enable')
    const scenes = []
    async function inspect(id) {
      await page.locator('#'+id).waitFor({state:'visible'})
      const result = await page.evaluate(async () => {
        await document.fonts.ready
        const next = () => new Promise(resolve => requestAnimationFrame(resolve))
        const stamps = []
        for (let i=0; i<21; i++) stamps.push(await next())
        const durations = stamps.slice(1).map((t,i)=>t-stamps[i]).sort((a,b)=>a-b)
        return {overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
          frameMedianMs:+durations[9].toFixed(1),frameMaxMs:+durations.at(-1).toFixed(1),
          canvases:[...document.querySelectorAll('canvas')].filter(c=>c.offsetWidth>0).length}
      })
      const {metrics} = await cdp.send('Performance.getMetrics')
      const heap = metrics.find(m=>m.name==='JSHeapUsedSize')
      scenes.push({id,...result,heapUsedBytes:heap?.value})
      assert.equal(result.overflow,0,'horizontal overflow: '+width+' / '+id)
    }
    try {
      await page.goto(base.href)
      await inspect('club')
      await page.locator('#story').fill('试音时听见老唱片。')
      await page.locator('#manualTune').click()
      await page.locator('.stringKey').first().click()
      await page.locator('#stringZh').fill('唱片响起时那一点说不清的期待')
      await page.locator('#saveString').click()
      await page.locator('#tuneRange').press('End')
      await inspect('tune')
      await page.locator('#sealStrings').click()
      await page.locator('#toMix').click()
      await inspect('mix')
      for (const bottle of await page.locator('.bottleTouch').all()) {
        if(touch) await bottle.tap()
        else await bottle.click()
      }
      await page.locator('#take').click()
      await inspect('result')
      await page.locator('#save').click()
      await page.locator('#savedNav').click()
      await inspect('shelf')
      assert.deepEqual(errors,[])
      rows.push({width,height,touch,scenes})
    } finally {await context.close()}
  }
  await writeFile(resolve(out,'viewport-matrix.json'),JSON.stringify({browser:browser.version(),rows},null,2)+'\n')
  console.log(rows.length+' viewports; '+rows.reduce((n,r)=>n+r.scenes.length,0)+' checks')
} finally {await browser.close()}
