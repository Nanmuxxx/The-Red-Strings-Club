import { ApiError } from './http'

/** A loopback preview has one process; reserve synchronously before each outgoing attempt. */
export function sessionBudget(raw: string | undefined) {
  const configured = Number(raw)
  let remaining = Number.isSafeInteger(configured) && configured > 0 ? configured : 0
  return {
    get available() { return remaining > 0 },
    reserve() {
      if (remaining === 0) throw new ApiError(429, 'budget_unavailable')
      remaining--
    },
  }
}
