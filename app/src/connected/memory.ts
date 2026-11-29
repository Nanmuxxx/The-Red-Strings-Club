import { leadLabel } from '../integration/drink-strings'
import { currentStorage } from './scope'
import { loadProfile } from '../features/private-pantry/profile'
import type { ArchiveRepository } from '../services/storage/archive'
import { parseMemoryContext, type MemoryContext } from '../services/ai/memory-context'

export interface MemorySettings {
  allowTaste: boolean
  allowHabit: boolean
  allowHistory: boolean
  allowStory: boolean
  habit: string
  historyId: string | null
  storyId: string | null
}
const key = 'red-strings-isack-memory-v1'
const defaults: MemorySettings = {
  allowTaste: false, allowHabit: false, allowHistory: false, allowStory: false,
  habit: '', historyId: null, storyId: null,
}
function settings(value: Partial<MemorySettings>): MemorySettings {
  return {
    allowTaste: value.allowTaste === true, allowHabit: value.allowHabit === true,
    allowHistory: value.allowHistory === true, allowStory: value.allowStory === true,
    habit: typeof value.habit === 'string' ? value.habit.trim().slice(0,120) : '',
    historyId: typeof value.historyId === 'string' ? value.historyId : null,
    storyId: typeof value.storyId === 'string' ? value.storyId : null,
  }
}
export function readMemory(): MemorySettings {
  try { return settings(JSON.parse(currentStorage().getItem(key) ?? '{}')) }
  catch { return { ...defaults } }
}
export function writeMemory(patch: Partial<MemorySettings>) {
  currentStorage().setItem(key, JSON.stringify(settings({ ...readMemory(), ...patch })))
  window.dispatchEvent(new Event('isack-memory-changed'))
}
export function eraseMemory() {
  currentStorage().removeItem(key)
  window.dispatchEvent(new Event('isack-memory-changed'))
}
export function isMemoryStorageKey(changed: string | null) { return !changed || changed.endsWith(key) }

export function conversationMemory(archive: ArchiveRepository): MemoryContext | undefined {
  const permissions = readMemory()
  const out: MemoryContext = {}
  if (permissions.allowTaste) {
    const taste = loadProfile().profile.tastePreferences
    if (Object.keys(taste).length) out.taste = taste
  }
  if (permissions.allowHabit && permissions.habit) out.habit = permissions.habit
  if (permissions.allowHistory || permissions.allowStory) {
    const items = archive.list().items
    const drink = permissions.allowHistory && items.find(i => i.record.id === permissions.historyId)?.record.drink
    if (drink && drink.schemaVersion === '3.0') out.history = { schemaVersion: '3.0', category: drink.category, lead: leadLabel(drink) }
    else if (drink) out.history = { schemaVersion: drink.schemaVersion, category: drink.category, lead: drink.confirmedEmotion.lead }
    const story = permissions.allowStory && items.find(i => i.record.id === permissions.storyId)?.record.story
    if (story && story.slice(0,180).trim()) out.story = story.slice(0,180).trim()
  }
  return Object.keys(out).length ? parseMemoryContext(out) : undefined
}
