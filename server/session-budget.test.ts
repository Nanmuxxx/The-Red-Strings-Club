import { expect, it, vi } from 'vitest'
import { sessionBudget } from './session-budget'
import { requestJson } from './qwen'

it('reserves synchronously for concurrent outbound attempts and keeps the charge after failure', async () => {
  const upstream = vi.fn(async () => { throw new Error('unavailable') })
  const budget = sessionBudget('2', upstream)
  const args = [new Request('https://example.invalid')] as const
  await Promise.allSettled([budget.fetch(...args), budget.fetch(...args), budget.fetch(...args)])
  expect(upstream).toHaveBeenCalledTimes(2)
  await expect(budget.fetch(...args)).rejects.toMatchObject({ code: 'budget_unavailable' })
})

it('keeps the caller-facing budget status for both JSON provider routes', async () => {
  const upstream = vi.fn()
  const budget = sessionBudget(undefined, upstream)
  expect(budget.enabled).toBe(false)
  await expect(requestJson({ key: 'fixture', model: 'fixture', endpoint: 'https://example.invalid' }, '', '',
    new AbortController().signal, { attempts: 0, promptTokens: 0, completionTokens: 0, unmeteredAttempts: 0 },
    budget.fetch)).rejects.toMatchObject({ status: 429, code: 'budget_unavailable' })
  expect(upstream).not.toHaveBeenCalled()
})
