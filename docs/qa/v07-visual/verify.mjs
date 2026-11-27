import {chromium} from 'playwright'
import {mkdir, writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base = process.argv[2] ?? 'http://127.0.0.1:8797'
const folder = 'docs/qa/v07-visual'
await mkdir(folder, {recursive:true})
const evidence = {origin:base, started:new Date().toISOString(), profiles:[]}
const browser = await chromium.launch()
async function walk(width,height) {
  const touch = width < 1000
  const context = await browser.newContext({viewport:{width,height}, deviceScaleFactor:1,isMobile:touch,hasTouch:touch,reducedMotion:'reduce',serviceWorkers:'allow'})
  // The worker can control a page before route interception. Keep this synthetic session read-only.
  await context.addInitScript(() => {
    const original = window.fetch.bind(window)
    window.visualUnexpectedWrites = []
    window.fetch = (input,init) => {
      const request = new Request(input,init)
      if (request.method!=='GET' && request.method!=='HEAD') {
        window.visualUnexpectedWrites.push(request.method+' '+new URL(request.url).pathname)
        return Promise.reject(new Error('Write blocked in visual acceptance'))
      }
      if (new URL(request.url).pathname==='/api/bartender/status') return Promise.resolve(Response.json({available:false,provider:'qwen'}))
      return original(input,init)
    }
  })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  const profile = {width,height,touch,checks:[],screens:{},unexpectedWrites:[],errors:[]}
  evidence.profiles.push(profile)
  await page.route('**/*', async route => {
    const request = route.request()
    if (new URL(request.url()).origin !== new URL(base).origin && !request.url().startsWith('data:')) return route.abort()
    if (request.method() !== 'GET' && request.method() !== 'HEAD') { profile.unexpectedWrites.push(request.method()+' '+new URL(request.url()).pathname); return route.abort() }
    if (new URL(request.url()).pathname === '/api/bartender/status') return route.fulfill({json:{available:false}})
    return route.continue()
  })
  page.on('pageerror', e => profile.errors.push(e.message))
  const house = async room => { await page.locator('#houseNav').click(); await page.locator('[data-room="'+room+'"]').click() }
  const snapshot = async(name,top=true) => {
    await page.locator('#toast').waitFor({state:'hidden'})
    if (top) await page.evaluate(()=>scrollTo(0,0))
    await page.evaluate(async()=>{await document.fonts.ready; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame)})
    const measurements = await page.evaluate(() => {
      const doc = document.documentElement
      const target = document.querySelector('dialog[open]') ?? document.querySelector('main section:not([hidden])')
      const controls = [...(target??doc).querySelectorAll('button, select, summary, textarea, input, a[href]')].filter(el=>el.checkVisibility() && el.getBoundingClientRect().width)
      const small = []
      const over = []
      const size = el => { const b = el.getBoundingClientRect(); return [Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)] }
      for (const el of controls) {
        const label = el.closest('label')
        const [x,y,w,h] = size(label && el instanceof HTMLInputElement && ['checkbox','range'].includes(el.type) ? label : el)
        const text = (el.getAttribute('aria-label') ?? (el.id || el.textContent)).trim().slice(0,32)
        if (Math.min(w,h)<32) small.push([text,w,h])
        if (x < -1 || x + w > innerWidth + 1) over.push([text,x,w])
      }
      return {viewport:[innerWidth, innerHeight],doc:[doc.clientWidth, doc.scrollWidth],scrollHeight: doc.scrollHeight, small, over}
    })
    profile.screens[name]=measurements
    assert.equal(measurements.doc[1], measurements.doc[0],width+' '+name+' horizontal overflow')
    if ([390,1440].includes(width)) await page.screenshot({path:folder+'/'+width+'-'+name+'.png',animations:'disabled'})
  }
  const state = async() => page.locator('#clubStage').evaluate(el=>el.toDataURL())
  try {
    await page.goto(base)
    await page.locator('html[data-environment=heritage]').waitFor()
    await snapshot('heritage')
    let same = await state()
    await page.waitForTimeout(300)
    assert.equal(await state(),same, 'reduced scene moved')
    const fingerprints = new Set([same])
    for (const env of ['rainy','midnight','classic','heritage']) {
      await house('settings')
      if (env==='rainy') await snapshot('settings')
      await page.locator('#artDirection').selectOption(env)
      await page.locator('html[data-environment='+env+']').waitFor()
      await page.keyboard.press('Escape')
      if (env === 'classic') {
        assert.equal(await page.locator('#clubStage').isVisible(),false)
        const before = await page.locator('#actor').getAttribute('src')
        await page.waitForTimeout(460)
        assert.equal(await page.locator('#actor').getAttribute('src'),before)
      } else {
        await page.locator('#clubStage').waitFor()
        fingerprints.add(await state())
        if (env!=='heritage') await snapshot(env)
      }
    }
    assert.equal(fingerprints.size,3)
    profile.checks.push('three distinct scenes, Classic fallback and reduced-motion image stability')
    if (width===1440) {
      await page.emulateMedia({reducedMotion:'no-preference'})
      const start=await state()
      await page.waitForTimeout(470)
      assert.notEqual(await state(),start)
      await house('settings')
      await page.getByRole('checkbox',{name:'静止画面'}).check()
      await page.keyboard.press('Escape')
      const paused=await state()
      await page.waitForTimeout(470)
      assert.equal(await state(),paused)
      await house('settings')
      await page.getByRole('checkbox',{name:'静止画面'}).uncheck()
      await page.keyboard.press('Escape')
      await page.emulateMedia({reducedMotion:'reduce'})
      profile.checks.push('normal animation and explicit static mode are distinct')
    }
    await page.locator('#music').click()
    await page.waitForFunction(()=>document.querySelector('#audio').currentTime>0.1)
    await page.locator('#music').click()
    assert.equal(await page.locator('#audio').evaluate(el=>el.paused),true)
    profile.checks.push('real score playback advances after a gesture, then pauses')
    await house('pantry')
    await page.locator('#privatePantry').waitFor()
    await snapshot('inventory')
    await page.keyboard.press('Escape')
    await page.locator('#story').fill('打烊后我把窗边最后一只玻璃杯擦干，听见隔壁修表铺的座钟终于走齐了。')
    if (width===390) {
      await page.setViewportSize({width,height:430})
      await page.locator('#story').focus()
      await page.locator('#story').scrollIntoViewIfNeeded()
      const field=await page.locator('#story').boundingBox()
      assert.ok(field.y>=0 && field.y+field.height<=430)
      await snapshot('short-input',false)
      await page.setViewportSize({width,height})
    }
    await page.locator('#toMood').click()
    await page.locator('#tune').waitFor()
    await snapshot('strings')
    await page.locator('#toMix').click()
    await page.locator('#mix').waitFor()
    const bottle=page.locator('.bottleTouch').first()
    await bottle.scrollIntoViewIfNeeded()
    const cd = await context.newCDPSession(page)
    const buttonBox=await bottle.boundingBox()
    let x=buttonBox.x+buttonBox.width/2, y=buttonBox.y+buttonBox.height/2
    if (touch) {
      const press=async()=>cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
      const cancel=async()=>cd.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
      const stable=async()=> {
        const first=await page.locator('#mixCanvas').getAttribute('data-total-ml')
        await page.waitForTimeout(300)
        assert.equal(await page.locator('#mixCanvas').getAttribute('data-total-ml'),first)
        assert.equal(await page.locator('#mixCanvas').getAttribute('data-pouring'),'false')
      }
      await press()
      await page.waitForFunction(()=>Number(document.querySelector('#mixCanvas').dataset.totalMl)>2)
      await cancel()
      await stable()
      profile.checks.push('CDP touchCancel stops both stream and volume')
      await bottle.evaluate(el=>el.addEventListener('pointerdown',e=>{el.dataset.testPointer=String(e.pointerId)}, {once:true}))
      await press()
      await page.waitForFunction(()=>document.querySelector('#mixCanvas').dataset.pouring==='true')
      // Process the pending capture before release, so Chromium actually emits lostpointercapture.
      await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-2,y}]})
      await bottle.evaluate(el=>{
        el.addEventListener('lostpointercapture',()=>{el.dataset.testCaptureLost='1'},{once:true})
        el.releasePointerCapture(Number(el.dataset.testPointer))
      })
      await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+1,y}]})
      await page.waitForFunction(()=>document.querySelector('.bottleTouch').dataset.testCaptureLost==='1')
      await stable()
      await cancel()
      profile.checks.push('lostpointercapture on the active bottle stops both stream and volume')
    } else {
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.waitForFunction(()=>Number(document.querySelector('#mixCanvas').dataset.totalMl)>2)
      await page.mouse.up()
    }
    await snapshot('mixology')
    await page.locator('#standard').click()
    await page.locator('#result').waitFor()
    await snapshot('receipt')
    await page.locator('#save').click()
    await page.locator('#savedNav').click()
    await page.locator('#shelf').waitFor()
    await snapshot('archive')
    await page.getByRole('button',{name:'记忆陈列柜'}).click()
    await snapshot('cabinet')
    await page.getByRole('button',{name:'照原方复做'}).click()
    await page.getByRole('dialog',{name:'照原方复做'}).waitFor()
    await snapshot('remake')
    await page.keyboard.press('Escape')
    profile.checks.push('offline rules, settings return, strings, real pour, receipt, archive, cabinet, remake')
    assert.equal(profile.errors.length,0)
    profile.unexpectedWrites.push(...await page.evaluate(()=>window.visualUnexpectedWrites))
    assert.equal(profile.unexpectedWrites.length,0)
    assert.equal(await page.locator('#platformNotice').isVisible(),false)
  } catch(e) { profile.failure=String(e); console.error(width,profile.failure) }
  await context.close()
  await writeFile(folder+'/walkthrough.json',JSON.stringify(evidence,null,2)+'\n')
}
try { for (const [width,height] of [[390,844],[1440,900],[320,568],[768,1024]]) await walk(width,height) }
finally { await browser.close() }
if (evidence.profiles.some(p=>p.failure)) process.exitCode=1
