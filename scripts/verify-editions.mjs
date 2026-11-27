import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'

const env = { ...process.env, DASHSCOPE_API_KEY: 'INTEGRATION_BUILD_CANARY' }
const run = script => execFileSync('npm', ['run', script], { env, stdio: 'pipe' })
const metadata = () => readFile('dist/sizes.json', 'utf8')
const first = await metadata()
run('build:portable')
run('build:web')
assert.equal(await metadata(), first, 'Edition artifacts differ across builds')
const info = JSON.parse(first)
const names = ['dist/portable/index.html', ...info.entries.map(entry => 'dist/web/' + entry.path)]
for (const name of names) {
  const bytes = await readFile(name)
  if (bytes.includes(0)) continue
  assert(!/INTEGRATION_BUILD_CANARY|DASHSCOPE_API_KEY|dashscope\.aliyuncs\.com|\bsk-[\w-]{24,}\b/.test(bytes.toString()),
    'Server credential marker in ' + name)
}
console.log('Verified identical hashes across two builds and scanned ' + names.length + ' client artifacts.')
