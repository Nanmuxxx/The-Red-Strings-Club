import { ApiError } from './http'

/** A loopback preview has one process; every outgoing attempt consumes its allowance. */
export function sessionBudget(raw: string | undefined, upstream: typeof fetch = fetch) {
  const configured = Number(raw)
  let remaining = Number.isSafeInteger(configured) && configured > 0 ? configured : 0
  return {
    enabled: remaining > 0,
    fetch: async (...args: Parameters<typeof fetch>) => {
      args[1]?.signal?.throwIfAborted()
      if (remaining === 0) throw new ApiError(429, 'budget_unavailable')
      remaining--
      return upstream(...args)
    },
  }
}
