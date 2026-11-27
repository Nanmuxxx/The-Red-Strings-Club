const prefix = 'rsc-platform-shell-v1-'
const cacheName = prefix + __VERSION__
const shell = __SHELL__
const optional = __OPTIONAL__

async function publicResource(path, digest, cache) {
  const request = new Request(new URL(path, self.location.origin), {
    credentials: 'omit', redirect: 'error', cache: path.startsWith('/assets/') ? 'default' : 'no-cache',
  })
  const response = await fetch(request)
  if (response.status !== 200 || /private|no-store/i.test(response.headers.get('cache-control') || '') ||
      response.headers.has('set-cookie')) throw new Error('Public asset unavailable')
  const bytes = await response.clone().arrayBuffer()
  const fingerprint = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  if (Array.from(fingerprint, byte => byte.toString(16).padStart(2, '0')).join('') !== digest)
    throw new Error('Asset version mismatch')
  await cache.put(request, response.clone())
  return response
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    try {
      for (const [path, digest] of Object.entries(shell)) await publicResource(path, digest, cache)
    } catch (error) {
      await caches.delete(cacheName)
      throw error
    }
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys())
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search ||
      request.headers.has('authorization') || request.headers.has('range')) return
  const path = url.pathname === '/index.html' ? '/' : url.pathname
  const digest = shell[path] || optional[path]
  if (!digest) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    return (await cache.match(path)) || publicResource(path, digest, cache)
  })())
})
