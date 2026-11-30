import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const habit = '合成验收：纸杯垫留在这台设备。'

async function openCard(page: Page) {
  await page.locator('#houseNav').click()
  await page.locator('#memberNav').click()
}
async function memory(page: Page) {
  await page.locator('#memberPrivacy').click()
  await page.locator('#memberMemory').click()
}
async function signInAndInstall(page: Page) {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await openCard(page)
  await page.locator('#memberLogin').click()
  await page.locator('#memberAmber').click()
  await page.locator('#memberDecline').click()
}
async function sessionStatus(context: BrowserContext) {
  return (await context.request.get('/api/club/session')).status()
}
async function signOutOffline(page: Page) {
  await page.locator('#memberReturnGuest').click()
  await expect(page.locator('#memberRoom')).toBeHidden()
  await openCard(page)
  await expect(page.locator('#memberCheckLogout')).toBeVisible()
  await expect(page.locator('#memberOpenSync')).toHaveCount(0)
}

test('verified tabs reopen offline, fresh tabs stay guest and offline sign-out locks every tab', async ({ page, context }) => {
  await signInAndInstall(page)
  await memory(page)
  await page.locator('#memoryHabitText').fill(habit)
  await page.locator('#memberSaveMemory').click()
  await page.locator('#memberClose').click()

  const sibling = await context.newPage()
  await sibling.goto('/')
  await openCard(sibling)
  await expect(sibling.locator('#memberOpenSync')).toBeVisible()
  await memory(sibling)
  await expect(sibling.locator('#memoryHabitText')).toHaveValue(habit)

  await context.setOffline(true)
  await page.reload()
  await openCard(page)
  await expect(page.locator('#memberOpenSync')).toBeVisible()
  await memory(page)
  await expect(page.locator('#memoryHabitText')).toHaveValue(habit)
  await page.locator('#memberClose').click()
  const fresh = await context.newPage()
  await fresh.goto('/')
  await openCard(fresh)
  await expect(fresh.locator('#memberLogin')).toBeVisible()
  await memory(fresh)
  await expect(fresh.locator('#memoryHabitText')).toHaveValue('')

  await openCard(page)
  await signOutOffline(page)
  await expect(sibling.locator('#memberRoom')).toBeHidden()
  await openCard(sibling)
  await expect(sibling.locator('#memberCheckLogout')).toBeVisible()
  await memory(sibling)
  await expect(sibling.locator('#memoryHabitText')).toHaveValue('')
  // The Node-side test probe can still reach the isolated backend while browser networking is off.
  expect(await sessionStatus(context)).toBe(200)
  await context.setOffline(false)
  await expect.poll(() => sessionStatus(context)).toBe(401)
  await expect(page.locator('#memberCheckLogout')).toHaveCount(0)
  await expect(page.locator('#memberLogin')).toBeVisible()
})

test('reconnecting an offline logout never revokes a replacement cookie for the same owner', async ({ page, context }) => {
  await signInAndInstall(page)
  const previous = await (await context.request.get('/api/club/session')).json()
  await context.setOffline(true)
  await signOutOffline(page)
  // The local test identity provider sets a fresh HttpOnly cookie outside the disconnected page.
  const login = await context.request.post('/api/club/login', {
    headers:{Origin:new URL(page.url()).origin}, data:{alias:'amber'},
  })
  expect(login.status()).toBe(200)
  const replacement = await login.json()
  expect(replacement.user.id).toBe(previous.user.id)
  expect(replacement.deviceId).not.toBe(previous.deviceId)
  await context.setOffline(false)
  await expect(page.locator('#memberOpenSync')).toBeVisible()
  const actual = await (await context.request.get('/api/club/session')).json()
  expect(actual.deviceId).toBe(replacement.deviceId)
  const listing = await context.request.get('/api/club/devices',{headers:{'X-Club-Account':replacement.user.id}})
  const {devices} = await listing.json()
  expect(devices.map((item:{id:string})=>item.id)).not.toContain(previous.deviceId)
})

test('a gateway denial immediately returns a previously signed-in tab to its guest archive', async ({page}) => {
  await signInAndInstall(page)
  await expect(page.locator('#memberOpenSync')).toBeVisible()
  await page.route('**/api/club/session?guest=1', route =>
    route.fulfill({status:403,contentType:'text/plain',body:'Session expired'}))
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.locator('#memberRoom')).toBeHidden()
  await openCard(page)
  await expect(page.locator('#memberGuest')).toBeVisible()
  await expect(page.locator('#memberOpenSync')).toHaveCount(0)
  expect(await page.evaluate(() => sessionStorage.getItem('rsc-private-tab-v1'))).toBeNull()
})
