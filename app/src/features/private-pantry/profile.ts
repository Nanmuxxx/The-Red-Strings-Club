import { currentMember, currentStorage } from '../../connected/scope'
import type { AnyDrinkSpec } from '../../domain/mixology/spec'
import { ingredients } from '../../domain/mixology/library'
import type { IngredientConstraints, TastePreferences } from '../../domain/mixology/types'
import { ingredientById, ingredientIssue } from '../../engines/advanced/catalog'
import { readPrivatePantry } from '../../integration/private-pantry'
import type { PantrySettings } from '../mixology/plan'

export const profileKey = 'red-strings-private-pantry-v1'
export interface PantryProfile {
  version: 1
  available: string[]
  frequent: string[]
  disliked: string[]
  excluded: string[]
  allergens: string[]
  tools: string[]
  tastePreferences: TastePreferences
  zeroOnly: boolean
}
export function emptyProfile(): PantryProfile {
  return { version: 1, available: [], frequent: [], disliked: [], excluded: [], allergens: [],
    tools: [], tastePreferences: {}, zeroOnly: true }
}
const unique = (values: string[]) => [...new Set(values)]
export function parseProfile(raw: string | null): PantryProfile {
  if (raw === null) return emptyProfile()
  const p = JSON.parse(raw)
  if (p?.version !== 1 || typeof p.zeroOnly !== 'boolean' ||
      !Array.isArray(p.available) || !Array.isArray(p.tools) ||
      ![p.frequent, p.disliked].every(v => Array.isArray(v) && v.length <= ingredients.length &&
        v.every(id => ingredientById.has(id)))) throw Error('invalid-profile')
  const decoded = readPrivatePantry({ protocol: 'rsc.lab.private-pantry/1', available: p.available,
    tools: p.tools, excluded: p.excluded, allergens: p.allergens, tastePreferences: p.tastePreferences })
  if (!decoded.ok) throw Error('invalid-profile')
  return { version: 1, zeroOnly: p.zeroOnly, available: decoded.constraints.available!,
    tools: decoded.constraints.tools!, excluded: decoded.constraints.excluded, allergens: decoded.constraints.allergens,
    frequent: unique(p.frequent), disliked: unique(p.disliked), tastePreferences: decoded.tastePreferences }
}
const sessionProfiles = new Map<string|null,string>()
if (typeof window !== 'undefined') {
  window.addEventListener('connected-clear-local', event => sessionProfiles.delete((event as CustomEvent<string|null>).detail))
}
function storage() {
  try { return currentStorage() } catch { return null }
}
export function loadProfile() {
  const store = storage()
  const raw = store ? store.getItem(profileKey) : sessionProfiles.get(currentMember()) ?? null
  return { raw, profile: parseProfile(raw) }
}
export async function storeProfile(profile: PantryProfile, expected: string | null) {
  const raw = JSON.stringify(parseProfile(JSON.stringify(profile)))
  const owner = currentMember()
  function write() {
    if (currentMember() !== owner) throw Error('会员身份已更改。')
    const store = storage()
    if ((store ? store.getItem(profileKey) : sessionProfiles.get(currentMember()) ?? null) !== expected)
      throw Error('另一页已更新酒柜，请合上后重新打开。')
    if (store) store.setItem(profileKey, raw)
    else sessionProfiles.set(owner,raw)
    window.dispatchEvent(new Event('pantry-updated'))
    return Boolean(store)
  }
  return navigator.locks ? navigator.locks.request(profileKey, write) : write()
}

function intersect(first: string[] | undefined, second: string[] | undefined) {
  if (!first || !second) return first ?? second
  return first.filter(id => second.includes(id))
}
export function forThisCup(temporary: PantrySettings, profile: PantryProfile, usePrivate: boolean): PantrySettings {
  const base = temporary.constraints
  const constraints: IngredientConstraints = { ...base,
    excluded: unique([...base.excluded, ...profile.excluded]), allergens: unique([...base.allergens, ...profile.allergens]) }
  if (usePrivate) {
    constraints.available = intersect(base.available, profile.available)
    constraints.tools = intersect(base.tools, profile.tools)
  }
  return { constraints, preferences: { ...(usePrivate ? profile.tastePreferences : {}), ...temporary.preferences } }
}

export function historicalConflict(drink: AnyDrinkSpec): string | undefined {
  let profile: PantryProfile
  try { profile = loadProfile().profile } catch { return '无法读取酒柜里的安全限制，请检查本地数据。' }
  if (!profile.excluded.length && !profile.allergens.length) return
  if (drink.schemaVersion === '1.0') return '初赛原料登记无法完整核实你当前的安全限制。仍可阅读原酒单。'
  for (const part of drink.ingredients) {
    const item = ingredientById.get(part.ingredientId)
    if (!item) return '这项历史原料缺少安全资料。'
    const warning = ingredientIssue(item, { excluded: profile.excluded, allergens: profile.allergens, adultConfirmed: true })
    if (warning) return warning
  }
}
