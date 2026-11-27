import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { createServer } from 'vite'

const root = new URL('../', import.meta.url)
const archived = new URL('competition/v0.1/index.html', root)
const source = readFileSync(existsSync(archived) ? archived : new URL('index.html', root), 'utf8')
const expectedSha = '11d8f92f97497a572e5714b2220a547c201631f41b4b9aa0c5cbe773fe2b5d4a'
assert.equal(createHash('sha256').update(source).digest('hex'), expectedSha, 'Expected the unmodified competition archive')
function section(start, end) {
  const from = source.indexOf(start)
  const to = source.indexOf(end, from)
  assert.ok(from >= 0 && to > from, 'Missing baseline section ' + start)
  return source.slice(from, to)
}
// The verified single-file submission defines its pure functions alongside DOM handlers.
const legacy = runInNewContext(section('const menu =', 'const themes =')
  + section('const voices=', 'function tuneEntry()')
  + section('function recipeData(entry)', 'const reduced=')
  + ';({recipeData,chordInfo})', {})
const server = await createServer({
  root: fileURLToPath(new URL('app/', root)), configFile: false,
  server: { middlewareMode: true, hmr: false }, appType: 'custom',
})
const json = value => JSON.parse(JSON.stringify(value))
let seed = 129
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed
}
let cases = 0
try {
  const engine = await server.ssrLoadModule('/src/engines/index.ts')
  for (let i = 0; i < 8192; i++) {
    const chord = Array.from({ length: 6 }, () => random() % 11)
    const tie = engine.ordering[random() % 6]
    const info = legacy.chordInfo({ key: tie, chord })
    if (!info) continue
    for (const alcohol of [false, true]) {
      const entry = { chord, key: info.main, story: '', alcohol }
      assert.deepEqual(json(engine.chordInfo(entry)), json(legacy.chordInfo(entry)))
      const baseline = legacy.recipeData(entry)
      const { drink, ingredients, steps, how } = engine.recipeData(entry)
      assert.deepEqual(json({ drink, ingredients, steps, how }), json(baseline))
      const amounts = ingredients.map(([, ml]) => 1 + random() % Math.round(ml * 1.5))
      const actual = { ...entry, amounts }
      const oldResult = legacy.recipeData(actual)
      const spec = engine.buildDrinkSpec(actual, 'final')
      assert.deepEqual(json(spec.ingredients.map(p => [p.name, p.amount])), json(oldResult.ingredients))
      assert.deepEqual(json(spec.steps), json(oldResult.steps))
      assert.ok(engine.validateDrinkSpec(spec))
      cases++
    }
  }
  console.log(cases + ' archived vs. foundation recipes matched (seed 129).')
} finally {
  await server.close()
}
