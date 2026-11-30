import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ApiError } from './http'

/** Reserve before every upstream attempt, including repairs and cup titles. */
export function sessionBudget(raw: string | undefined, grantDirectory?: string) {
  const configured = Number(raw)
  const limit = Number.isSafeInteger(configured) && configured > 0 ? configured : 0
  let spent = 0
  if (grantDirectory) mkdirSync(grantDirectory, {recursive:true, mode:0o700})

  function remaining() {
    if (!grantDirectory) return limit - spent
    const used = readdirSync(grantDirectory).filter(name => /^attempt-[1-9]\d*$/.test(name)).length
    return Math.max(0, limit - used)
  }

  return {
    get remaining() { return remaining() },
    get available() { return remaining() > 0 },
    reserve() {
      if (!remaining()) throw new ApiError(429, 'budget_unavailable')
      if (!grantDirectory) {
        spent++
        return
      }
      // Exclusive markers survive restart and prevent two local previews spending one slot.
      for (let number = 1; number <= limit; number++) {
        try {
          writeFileSync(join(grantDirectory, 'attempt-' + number), '', {flag:'wx', mode:0o600})
          return
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
        }
      }
      throw new ApiError(429, 'budget_unavailable')
    },
  }
}
