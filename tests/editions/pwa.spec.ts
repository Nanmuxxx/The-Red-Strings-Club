import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { serveAndCollect } from '../support/serve-drink'
test('installed public shell, network-only API, offline four acts and export', async ({ page, context, request }) => {
  const metadata = JSON.parse(await readFile('dist/sizes.json', 'utf8'))
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest.display).toBe('standalone')
  for (const icon of manifest.icons) {
    const bytes = await (await request.get(icon.src)).body()
    expect(bytes.readUInt32BE(16) + 'x' + bytes.readUInt32BE(20)).toBe(icon.sizes)
  }
  const session = await context.newCDPSession(page)
  expect((await session.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])
  await session.detach()
  const sentinel = 'fictional-private-sample'
  await page.evaluate(async text => {
    await fetch('/api/bartender', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text})})
    await fetch('/?sample=' + text, {cache:'no-store'})
  }, sentinel)
  const stored = await page.evaluate(async () => {
    const keys = await caches.keys()
    const shell = await caches.open(keys.find(k => k.startsWith('rsc-platform-shell-'))!)
    return (await shell.keys()).map(req => new URL(req.url).pathname + new URL(req.url).search)
  })
  expect(stored.sort()).toEqual(metadata.shell.sort())
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('#platformNotice')).toContainText('网络已断开')
  expect(await page.evaluate(async () => {
    try { await fetch('/api/bartender/status'); return 'response' } catch { return 'network-error' }
  })).toBe('network-error')
  await expect(page.locator('#adaptiveStringsMode')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#classicStringsMode').click()
  await page.locator('#story').fill(sentinel)
  await page.locator('#toMood').click()
  await expect(page.locator('#useLocal')).toBeVisible()
  await page.locator('#useLocal').click()
  await serveAndCollect(page, sentinel)
  expect(await page.evaluate(() => Object.values(localStorage).join(' '))).not.toContain(sentinel)
})


test('waits for every active tab, upgrades and only removes its own old shell', async ({ context }) => {
  const { testHost } = await import('./test-host')
  const host = await testHost('web')
  try {
    const first = await context.newPage()
    const second = await context.newPage()
    await first.goto(host.url)
    await first.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
    await second.goto(host.url)
    const old = await first.evaluate(async () => {
      await caches.open('unrelated-cache')
      return (await caches.keys()).find(k => k.startsWith('rsc-platform-shell-'))
    })
    await first.locator('#story').fill('虚构的未完成酒单')
    host.revise('incomplete-rollout', true)
    const failedInstall = await first.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready
      const finished = new Promise<string>(resolve => reg.addEventListener('updatefound', () => {
        const worker = reg.installing!
        worker.addEventListener('statechange', () => {
          if (worker.state === 'redundant' || worker.state === 'installed') resolve(worker.state)
        })
      }, {once:true}))
      await reg.update()
      return finished
    })
    expect(failedInstall).toBe('redundant')
    expect(await first.evaluate(() => caches.keys())).not.toContain('rsc-platform-shell-v1-incomplete-rollout')
    await first.reload()
    await expect(first.locator('#story')).toBeVisible()
    await first.locator('#story').fill('虚构的未完成酒单')
    host.revise('second-local-version')
    await first.evaluate(async () => { await (await navigator.serviceWorker.ready).update() })
    await expect(first.locator('#platformNotice')).toContainText('新版酒馆已就绪')
    await expect(first.locator('#story')).toHaveValue('虚构的未完成酒单')
    await first.close()
    expect(await second.evaluate(async () => Boolean((await navigator.serviceWorker.ready).waiting))).toBe(true)
    await second.close()
    const next = await context.newPage()
    await next.goto(host.url)
    await expect.poll(() => next.evaluate(() => caches.keys())).toEqual(expect.arrayContaining(['unrelated-cache','rsc-platform-shell-v1-second-local-version']))
    await expect.poll(() => next.evaluate(() => caches.keys())).not.toContain(old)
  } finally { await host.close() }
})

test('loads the full CJK font for extended text and respects a paused score until enabled', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('red-strings-audio-v1', JSON.stringify({enabled:false})))
  const loaded: string[] = []
  page.on('request', req => loaded.push(new URL(req.url()).pathname))
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready.then(() => true))
  expect(loaded.some(path => path.includes('fusion-zh-hans-') || path.endsWith('.m4a'))).toBe(false)
  const fullFont = page.waitForResponse(r => r.url().includes('fusion-zh-hans-') && r.ok())
  await page.locator('#story').fill('一只鹭。')
  await fullFont
  expect(loaded.some(path => path.endsWith('.m4a'))).toBe(false)
  const score = page.waitForResponse(r => r.url().endsWith('.m4a') && r.ok())
  await page.locator('#music').click()
  await score
})

test('installs, launches standalone, reloads offline and removes the app from an isolated Chromium profile', async () => {
  const { chromium } = await import('@playwright/test')
  const { testHost } = await import('./test-host')
  const host = await testHost('web')
  const profile = await chromium.launchPersistentContext('', { channel: 'chromium', headless: true })
  const browserTab = profile.pages()[0]
  const manifestId = host.url + '/'
  let installed = false
  try {
    await browserTab.goto(manifestId)
    await browserTab.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
    const session = await profile.newCDPSession(browserTab)
    try {
      await session.send('PWA.install', { manifestId, installUrlOrBundleUrl: manifestId })
      installed = true
      await session.send('PWA.changeAppUserSettings', { manifestId, displayMode: 'standalone' })
      const appTab = profile.waitForEvent('page')
      await session.send('PWA.launch', { manifestId })
      const app = await appTab
      await expect(app.locator('#story')).toBeVisible()
      expect(await app.evaluate(() => matchMedia('(display-mode: standalone)').matches)).toBe(true)
      await profile.setOffline(true)
      await app.reload()
      await expect(app.locator('#story')).toBeVisible()
    } finally {
      if (installed) await session.send('PWA.uninstall', { manifestId })
    }
  } finally {
    await profile.close()
    await host.close()
  }
})

test('default score follows browser autoplay permission and remembers a deliberate pause', async () => {
  const { chromium } = await import('@playwright/test')
  const { testHost } = await import('./test-host')
  for (const policy of ['document-user-activation-required', 'no-user-gesture-required']) {
    const browser = await chromium.launch({args:['--autoplay-policy=' + policy]})
    try {
      for (const edition of ['web', 'portable'] as const) {
        const host = await testHost(edition)
        const page = await browser.newPage()
        try {
          await page.goto(host.url)
          await page.waitForLoadState('networkidle')
          const button = page.locator('#music')
          const score = page.locator('#audio')
          if (policy === 'document-user-activation-required') {
            await expect(score).toHaveJSProperty('paused',true)
            await expect(button).toHaveAttribute('aria-pressed','false')
            expect(host.take().filter(row => row.path.endsWith('.m4a'))).toEqual([])
            await page.locator('#story').focus()
            await page.keyboard.type('a')
          }
          await expect(button).toHaveAttribute('aria-pressed','true')
          await expect.poll(() => score.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0)
          await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true})))
          await expect(score).toHaveJSProperty('paused',true)
          await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true})))
          await expect(button).toHaveAttribute('aria-pressed','true')
          await button.click()
          await page.reload()
          await page.locator('#story').click()
          await expect(button).toHaveAttribute('aria-pressed','false')
          await expect(score).toHaveJSProperty('paused',true)
          await button.click()
          await expect(button).toHaveAttribute('aria-pressed','true')
        } finally {
          await page.close()
          await host.close()
        }
      }
    } finally { await browser.close() }
  }
})

test('a missing score keeps the control stopped and can be retried after recovery', async ({page}) => {
  const missing = '**/*.m4a'
  await page.route(missing, route => route.abort('failed'))
  await page.goto('/')
  await page.locator('#story').click()
  await expect.poll(() => page.locator('#audio').evaluate((el: HTMLAudioElement) => el.error?.code)).toBeTruthy()
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed','false')
  await page.unroute(missing)
  await page.locator('#music').click()
  await expect(page.locator('#music')).toHaveAttribute('aria-pressed','true')
  await expect.poll(() => page.locator('#audio').evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0)
})
