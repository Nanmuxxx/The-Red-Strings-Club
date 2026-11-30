// Offline evaluation only: the production adapter receives the archived model text
// from an injected transport. Never use a provider key, endpoint or production story.
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'))
const archive = '../../docs/adaptive-validation/live/original/'
const stories = await read('../../docs/v09-quality/ai/stories.json')
const ids = new Set(stories.map(row => row.id))
assert.equal(ids.size, stories.length)
assert.ok(stories.length >= 30)
assert.ok(new Set(stories.map(row => row.theme)).size >= 10)
const vite = await createServer({configFile: false, envDir: false, logLevel: 'error',
  appType: 'custom', server: {middlewareMode: true, hmr: false}})
try {
  const {parseRequest} = await vite.ssrLoadModule('/app/src/services/ai/protocol.ts')
  const {systemPrompt} = await vite.ssrLoadModule('/server/prompt.ts')
  const {createBartender} = await vite.ssrLoadModule('/server/bartender.ts')
  const hash = (s) => createHash('sha256').update(s).digest('hex')
  const inputs = new Map(stories.map(row => {
    assert.ok(row.evidence && row.pitfall)
    const request = parseRequest({schemaVersion:'2.0', requestId:'evaluation-' + row.id,
      consent:true, language:row.language, turns:row.turns})
    return [row.id, request]
  }))
  const manifest = await read(archive + 'manifest.json')
  const reports = []
  for (let i = 1; i <= manifest.paidAttempts; i++) {
    const capture = await read(archive + 'attempt-' + i + '-model.json')
    const input = inputs.get(capture.currentCase)
    const original = await read(archive + 'case-' + capture.currentCase + '.json')
    assert.deepEqual(input.turns, original.turns[0].request.turns)
    let count = 0
    const api = createBartender({DASHSCOPE_API_KEY:'offline-recording'}, {fetchUpstream:async () => {
      count++
      // A replay repeats precisely the same bytes on a structural retry.
      return Response.json({choices:[{finish_reason:capture.finishReason, message:{content:capture.modelContent}}]})
    }})
    const res = await api.handle(new Request('http://localhost/api/bartender', {
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)}))
    const reply = await res.json()
    reports.push({id:capture.currentCase, attempt:i, recordedModel:capture.responseModel,
      contentSha256:hash(capture.modelContent), elapsedMs:capture.elapsedMs, http:res.status,
      state:reply.conversationState ?? reply.error?.code, localReads:count})
  }
  console.log(JSON.stringify({casesChecked:inputs.size, themes:new Set(stories.map(s=>s.theme)).size,
    promptSha256:hash(systemPrompt('zh',false,true,true)), networkModelCalls:0, archivedAttempts:reports},null,2))
} finally {
  await vite.close()
}
