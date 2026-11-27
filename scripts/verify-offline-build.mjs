import assert from 'node:assert/strict'
import { copyFileSync, readdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const dist = new URL('../dist/portable/', import.meta.url)
assert.deepEqual(readdirSync(dist), ['index.html'], 'The offline build must contain exactly one file')
const html = readFileSync(new URL('index.html', dist), 'utf8')
const embedded = new Set(
  Array.from(html.matchAll(/base64,([A-Za-z0-9+/=]+)/g), match =>
    createHash('sha256').update(Buffer.from(match[1], 'base64')).digest('hex')),
)
for (const folder of ['audio', 'fonts', 'scene']) {
  const assets = new URL('../app/src/assets/' + folder + '/', import.meta.url)
  for (const name of readdirSync(assets)) {
    const hash = createHash('sha256').update(readFileSync(new URL(name, assets))).digest('hex')
    assert.ok(embedded.has(hash), 'Missing embedded asset ' + name)
  }
}
console.log('Verified single-file HTML with all source audio, fonts and pixel assets.')

// Preserve the Phase 3 offline entry used by existing callers.
copyFileSync(new URL('index.html', dist), new URL('../index.html', dist))
