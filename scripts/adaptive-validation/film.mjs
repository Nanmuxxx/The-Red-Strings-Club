// Film two actual browser conversations while the metered provider is running.
// Only the explicitly armed story turn may enter the paid adapter.
import {chromium, expect} from '@playwright/test'
import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

export async function openFilm(origin, output, api) {
  const url = new URL(origin)
  assert.equal(url.hostname, '127.0.0.1')
  const dir = join(output,'film')
  await mkdir(dir)
  const browser = await chromium.launch()
  const sessions = new Map()
  async function start(record) {
    const mobile = ['B','E'].includes(record.id)
    const viewport = mobile ? {width:390,height:844} : {width:1280,height:800}
    const context = await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,
      reducedMotion:'reduce',recordVideo:{dir,size:viewport}})
    const page = await context.newPage()
    page.setDefaultTimeout(5500)
    const session = {context,page,slot:null}
    sessions.set(record.id,session)
    await page.route('**/api/bartender/status', async route=>{
      const res = await api.handle(new Request(route.request().url()))
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()})
    })
    await page.route('**/api/bartender',async route=>{
      const armed = session.slot
      session.slot = null
      if (!armed) return route.abort()
      try {
        const input = route.request().postDataJSON()
        assert.deepEqual(input.turns,armed.turns)
        assert.equal(input.consent,true)
        assert.equal(input.schemaVersion,'2.0')
        assert.equal(input.memory,undefined)
        const waitingShot = setTimeout(async ()=>{
          if (await page.locator('#talk').getAttribute('data-state').catch(()=>null)==='waiting')
            await page.screenshot({path:join(dir,record.id+'-waiting.png')}).catch(()=>{})
        },350)
        const res = await armed.send(input).finally(()=>clearTimeout(waitingShot))
        const raw = await res.clone().text()
        await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:raw})
        armed.resolve({request:input,response:res})
      } catch (error) {
        await route.abort().catch(()=>{})
        armed.reject(error)
      }
    })
    await page.addInitScript(()=>{
      const events = []
      window.filmEvents = events
      document.addEventListener('click',event=>{
        if (event.target instanceof Element && event.target.closest('#consentSend,#toMood'))
          events.push({event:'click',id:event.target.closest('button')?.id,ms:performance.now()})
      },true)
      new MutationObserver(records=>{
        for (const {target} of records) {
          if (target.id !== 'talk') continue
          const state = target.dataset.state
          if (state === events.at(-1)?.state) continue
          events.push({event:'state',state,ms:performance.now(),
            pose:document.documentElement.dataset.isackPose,
            cancelVisible:document.getElementById('cancelTalk')?.getClientRects().length>0})
        }
      }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-state']})
    })
    await page.goto(url.href)
    await page.locator('#story').fill(record.story)
    await page.waitForTimeout(950) // Keep the submitted story legible in the recording.
    await page.locator('#toMood').click()
    await expect(page.locator('#consentSend')).toBeVisible()
    await page.waitForTimeout(750)
    return session
  }
  async function exchange(record,turns,send) {
    const session = sessions.get(record.id) ?? await start(record)
    const {page} = session
    const first = turns.length===1
    if (!first) await page.locator('#story').fill(turns.at(-1).text)
    const arrived = new Promise((resolve,reject)=>{session.slot={turns,send,resolve,reject}})
    const delivered = page.waitForResponse(r=>new URL(r.url()).pathname==='/api/bartender',{timeout:35000})
    const event = await Promise.all([arrived,page.locator(first?'#consentSend':'#toMood').click(),delivered])
    return event[0]
  }
  async function finish(record) {
    const {page,context} = sessions.get(record.id)
    const shot = name=>page.screenshot({path:join(dir,record.id+'-'+name+'.png')})
    const names = record.id==='E' ? ['想留下的盼头','让自己歇一会儿'] : ['想念下次见面','留给重逢的温柔']
    const direction = record.id==='E' ? 'tart' : 'fresh'
    const stages = []
    async function capturePlan(stage) {
      await page.locator('#sealStrings').click()
      stages.push({stage,name:await page.locator('#tuneRecipe').textContent(),parts:await page.locator('#tuneParts').innerText()})
    }
    const rows = record.finalReply?.suggestedEmotionProfile?.strings
    if (rows?.length) {
      await expect(page.locator('#previewStrings')).toContainText(rows[0].labelZh)
      await writeFile(join(dir,record.id+'-wait.json'),JSON.stringify(await page.evaluate(()=>window.filmEvents),null,2)+'\n')
      await expect(page.locator('#talkChoices')).toBeHidden()
      await shot('suggestion')
      await page.waitForTimeout(1200) // Reading beat for the uncut acceptance film.
      await page.locator('#acceptSuggestion').click()
      await page.locator('.stringKey').first().click()
      await shot('strings')
      await page.waitForTimeout(900)
      if (['B','E'].includes(record.id)) {
        await capturePlan('initial')
        await page.locator('#stringDetails > summary').click()
        await page.locator('#nameString').click()
        await page.locator('#stringZh').fill(names[0])
        await expect(page.locator('#intentKeys button[value=balanced]')).toHaveAttribute('aria-pressed','true')
        await page.locator('#intentKeys button[value="'+direction+'"]').click()
        await page.locator('#saveString').click()
        await capturePlan('renamed')
        if (rows.length>1) {
          await page.locator('.stringKey').nth(1).click()
          await page.locator('#removeString').click()
          await capturePlan('removed')
        }
        await page.locator('.stringKey').nth(1).click()
        await page.locator('#stringZh').fill(names[1])
        await page.locator('#intentKeys button[value=round]').click()
        await page.locator('#saveString').click()
      }
      if (stages.length) await capturePlan('added')
      await page.locator('.stringKey').first().click()
      await page.locator('#tuneRange').press('End')
      await capturePlan('final')
      await writeFile(join(dir,record.id+'-plans.json'),JSON.stringify(stages,null,2)+'\n')
      await page.locator('#toMix').click()
      for (const bottle of await page.locator('.bottleTouch').all()) await bottle.click()
      await page.getByRole('button',{name:/倒出/}).first().click()
      await page.locator('#take').click()
      await shot('receipt')
      await page.waitForTimeout(1100)
      await page.locator('#save').click()
      const drink = await page.evaluate(()=>{
        const key=Object.keys(localStorage).find(k=>k.startsWith('red-strings-archive-v2:'))
        return JSON.parse(localStorage.getItem(key)).drink
      })
      assert.equal(drink.schemaVersion,'3.0')
      assert.equal(drink.confirmedEmotion.strings[0].confirmedIntensity,10)
      if (['B','E'].includes(record.id)) {
        assert.deepEqual(drink.confirmedEmotion.strings.slice(0,2).map(s=>[s.labelZh,s.flavorIntent]),
          [[names[0],[direction]],[names[1],['round']]])
      }
      await page.reload()
      await page.locator('#savedNav').click()
      await page.locator('.savedItem').first().click()
      await page.getByRole('button',{name:'照原方复做'}).click()
      const remake = page.getByRole('dialog',{name:'照原方复做'})
      for (const line of drink.ingredients) await expect(remake).toContainText(line.name+'　'+line.amount+' mL')
      for (const box of await remake.getByRole('checkbox').all()) await box.check()
      await expect(remake.getByRole('status')).toHaveText('原方复做完成。')
      await shot('remake')
      await page.waitForTimeout(800)
      await writeFile(join(dir,record.id+'-saved-drink.json'),JSON.stringify(drink,null,2)+'\n')
    }
    const video = page.video()
    await context.close()
    await video.saveAs(join(dir,record.id+'-journey.webm'))
    await video.delete()
    sessions.delete(record.id)
  }
  return {exchange, finish, close:()=>browser.close()}
}
