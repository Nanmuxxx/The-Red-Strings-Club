import { createServer } from 'vite'
import { performance } from 'node:perf_hooks'

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
try {
  const { recommend } = await server.ssrLoadModule('/app/src/engines/advanced/index.ts')
  const { recipeData } = await server.ssrLoadModule('/app/src/engines/recipe.ts')
  const keys = ['spark', 'rain', 'warm', 'bright', 'quiet', 'fresh']
  const limits = { excluded: [], allergens: [], adultConfirmed: false }
  const inputs = Array.from({ length: 120 }, (_, i) => ({
    key: keys[i % 6],
    alcohol: false,
    story: '',
    chord: keys.map((_, j) => (i * 7 + j * 3) % 11),
  }))
  for (const [name, run] of Object.entries({
    legacy: (e) => recipeData(e),
    advanced: (e) => recommend(e, {}, limits),
  })) {
    for (const e of inputs.slice(0, 15)) run(e)
    const ms = inputs
      .map((e) => {
        const t = performance.now()
        run(e)
        return performance.now() - t
      })
      .sort((a, b) => a - b)
    console.log(
      JSON.stringify({
        engine: name,
        runs: ms.length,
        node: process.version,
        medianMs: +ms[60].toFixed(3),
        p95Ms: +ms[113].toFixed(3),
        maxMs: +ms.at(-1).toFixed(3),
      }),
    )
  }
  const run = (key, p = {}, available) =>
    recommend({ key, alcohol: false, story: '', chord: keys.map((k) => (k === key ? 10 : 0)) }, p, {
      ...limits,
      available,
    }).candidates[0]
  for (const [key, p, available] of [
    ['spark', {}],
    ['quiet', {}],
    ['warm', { sweetness: -1 }],
    ['warm', { sweetness: 1 }],
    ['rain', {}, ['soda', 'orange']],
    ['rain', {}, ['soda', 'apple']],
  ]) {
    const c = run(key, p, available)
    console.log(
      key,
      p,
      available,
      c?.recipe.id,
      c?.lines.map((l) => l.ingredientId + ' ' + l.ml).join(', '),
    )
  }
} finally {
  await server.close()
}
