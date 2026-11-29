import { ordering, type Category, type EmotionString } from '../../domain/model'
import { axes, type TastePreferences } from '../../domain/mixology/types'

export interface MemoryContext {
  taste?: TastePreferences
  habit?: string
  history?: { schemaVersion: '1.0' | '2.0'; category: Category; lead: EmotionString } | { schemaVersion: '3.0'; category: Category; lead: string }
  story?: string
}

function object(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
function invalid(): never { throw new TypeError('Invalid bartender protocol data') }
function shortText(v: unknown, max: number) {
  if (typeof v !== 'string' || !v.trim() || v.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(v)) invalid()
  return v.trim()
}

/** The proxy only accepts the small set of guest-approved fields. No archive lookup or identifiers. */
export function parseMemoryContext(v: unknown): MemoryContext {
  if (!object(v) || !Object.keys(v).length || Object.keys(v).some(k => !['taste','habit','history','story'].includes(k))) invalid()
  const out: MemoryContext = {}
  if ('taste' in v) {
    if (!object(v.taste) || !Object.keys(v.taste).length || Object.keys(v.taste).some(k => !axes.some(axis => axis === k))) invalid()
    out.taste = {}
    for (const key of axes) if (key in v.taste) {
      const n = v.taste[key]
      if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 1) invalid()
      out.taste[key] = n
    }
  }
  if ('habit' in v) out.habit = shortText(v.habit, 120)
  if ('story' in v) out.story = shortText(v.story, 180)
  if ('history' in v) {
    const h = v.history
    if (!object(h) || Object.keys(h).length !== 3 ||
        (h.category !== 'zero-proof' && h.category !== 'cocktail')) invalid()
    if (h.schemaVersion === '3.0') {
      out.history = { schemaVersion: '3.0', category: h.category, lead: shortText(h.lead, 48) }
    } else {
      if (h.schemaVersion !== '1.0' && h.schemaVersion !== '2.0') invalid()
      const lead = ordering.find(k => k === h.lead)
      if (!lead) invalid()
      out.history = { schemaVersion: h.schemaVersion, category: h.category, lead }
    }
  }
  return out
}
