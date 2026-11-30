import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { recipes } from '../app/src/domain/mixology/library'
import { createBartender } from './bartender'
import { sessionBudget } from './session-budget'

it('reserves exactly the configured number of attempts', () => {
  const budget = sessionBudget('2')
  budget.reserve()
  expect(budget.available).toBe(true)
  budget.reserve()
  expect(budget.available).toBe(false)
  expect(() => budget.reserve()).toThrow('budget_unavailable')
  for (const limit of [undefined, '-1', '0', 'x', '0.5']) expect(sessionBudget(limit).available).toBe(false)
})

it('blocks a repair and subsequent narrative before counting or sending them, and turns off the capability', async () => {
  const upstream = vi.fn(async () => Response.json({
    choices: [{ finish_reason: 'stop', message: { content: '{}' } }],
    usage: { prompt_tokens: 10, completion_tokens: 1 },
  }))
  const server = createBartender({ DASHSCOPE_API_KEY: 'test-only' }, { budget: sessionBudget('1'), fetchUpstream: upstream })
  const url = 'http://localhost/api/bartender'
  const post = (path: string, body: unknown) => new Request(url + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const status = async () => (await server.handle(new Request(url + '/status'))).json()
  expect(await status()).toEqual({ available: true, provider: 'qwen' })
  const reply = await server.handle(post('', {
    schemaVersion: '1.0', language: 'en', consent: true, requestId: crypto.randomUUID(),
    turns: [{ role: 'user', text: 'I heard a train leaving.' }],
  }))
  expect(reply.status).toBe(429)
  expect(await reply.json()).toMatchObject({ error: { code: 'budget_unavailable' } })
  expect(await status()).toEqual({ available: false, provider: null })
  const recipe = recipes.find(r => r.id === 'orange-soda')!
  const narrative = await server.handle(post('/narrative', {
    consent: true, requestId: crypto.randomUUID(), recipe: recipe.id, summary: '',
    levels: [10,0,0,0,0,0], lead: 'spark', adultConfirmed: false,
    lines: recipe.slots.map(s => ({ slotId: s.ingredientId, ingredientId: s.ingredientId, ml: s.ml })),
  }))
  expect(narrative.status).toBe(429)
  expect(await narrative.json()).toMatchObject({ error: { code: 'budget_unavailable' } })
  expect(upstream).toHaveBeenCalledTimes(1)
  expect(server.usage()).toEqual({ attempts: 1, unmeteredAttempts: 0, promptTokens: 10, completionTokens: 1 })
})

it('keeps five owner attempts across previews and restarts, including repairs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'club-owner-grant-'))
  try {
    const first = sessionBudget('5', dir)
    const second = sessionBudget('5', dir)
    expect(first.remaining).toBe(5)
    for (const client of [first, second, second, first, second]) client.reserve()
    expect(sessionBudget('5', dir).remaining).toBe(0)
    expect(() => first.reserve()).toThrow('budget_unavailable')
  } finally {
    rmSync(dir, {recursive:true, force:true})
  }
})
