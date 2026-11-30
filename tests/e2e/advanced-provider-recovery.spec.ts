import { expect, test } from '@playwright/test'

const failures = [
  {name:'timeout', status:504},
  {name:'invalid JSON', status:200},
  {name:'empty body', status:200},
  {name:'disconnected', status:0},
  {name:'duplicate', status:409},
  {name:'rate_limited', status:429},
  {name:'budget_unavailable', status:429},
]

for (const failure of failures) {
  test('manual receipt after ' + failure.name, async ({page}) => {
    await page.route('**/api/bartender/status', route => route.fulfill({
      headers:{'X-Bartender-Strings':'adaptive-1'}, json:{available:true, provider:'qwen'},
    }))
    let requests = 0
    await page.route('**/api/bartender', async route => {
      requests++
      if (!failure.status) return route.abort('internetdisconnected')
      if (failure.status === 200) return route.fulfill({
        headers:{'Content-Type':'application/json', 'X-Bartender-Source':'qwen'},
        body: failure.name === 'empty body' ? '' : '{',
      })
      return route.fulfill({status:failure.status, json:{error:{code:failure.name}}})
    })
    await page.goto('/?strings=adaptive')
    await page.locator('#story').fill('雨停了，我把伞撑在门口晾干。')
    await page.locator('#toMood').click()
    await page.locator('#consentSend').click()
    await expect(page.locator('#talk')).toHaveAttribute('data-state', 'failed')
    await page.locator('#useLocal').click()
    await page.locator('.stringKey').first().click()
    await page.locator('#stringZh').fill('刚停的雨')
    await page.locator('#saveString').click()
    await page.locator('#sealStrings').click()
    await page.locator('#toMix').click()
    await page.locator('#standard').click()
    await expect(page.locator('#chordReceipt')).toContainText('刚停的雨')
    expect(requests).toBe(1)
  })
}
