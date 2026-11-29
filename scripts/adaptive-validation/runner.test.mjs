import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

function run(cap, id) {
  return spawnSync(process.execPath, ['scripts/adaptive-validation/run.mjs','--attempts=' + cap, '--run-id=' + id],
    {encoding:'utf8', timeout:15000})
}
function output(result) {
  const manifest = JSON.parse(result.stdout)
  const parse = name => JSON.parse(readFileSync(join(manifest.output, name), 'utf8'))
  const journal = readFileSync(join(manifest.output, 'attempts.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line))
  return {manifest, parse, journal}
}
test('six dry responses include a repair and actual clarification, never bill or accept reused run IDs', () => {
  const id = 'test-' + randomUUID()
  const result = run(9, id)
  assert.equal(result.status,0,result.stderr)
  const {manifest,parse,journal} = output(result)
  assert.equal(manifest.reserved,8)
  assert.equal(manifest.paidAttempts,0)
  assert.equal(manifest.usage.attempts,8)
  assert.equal(journal.length,16)
  assert.equal(parse('case-A.json').turns[0].attemptNumbers.length,2)
  assert.equal(parse('case-E.json').turns.length,2)
  assert.equal(parse('quality-inventory.json').origin,'fixture:dry-run')
  assert.equal(parse('quality-inventory.json').completedSuggestions,6)
  assert.deepEqual(JSON.parse(parse('attempt-1-model.json').modelContent),{invalid:true})
  assert.notEqual(run(9,id).status,0)
  assert.equal(output(result).journal.length,16)
})
test('six physical slots protect every first turn and prevent all excess repair and follow-up attempts', () => {
  const result = run(6, 'test-' + randomUUID())
  assert.equal(result.status,2,result.stderr)
  const {manifest,parse,journal} = output(result)
  assert.equal(manifest.reserved,6)
  assert.equal(manifest.usage.attempts,6)
  assert.equal(manifest.paidAttempts,0)
  assert.equal(journal.filter(event => event.event === 'reserved').map(event => event.caseId).join(''),'ABCDEF')
  assert.equal(parse('case-E.json').finalReply,null)
  assert.equal(parse('case-E.json').outcome,'budget_unavailable')
  assert.equal(parse('case-A.json').turns[0].reply,null)
})
