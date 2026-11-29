/** Session and wire format for open emotional expression. Flavor directions are house art choices. */
export const ADAPTIVE_MAPPING_VERSION = 'adaptive-flavor/1.0' as const
export const flavorDirections = ['balanced', 'tart', 'sweet', 'bitter', 'spiced', 'fresh', 'round'] as const
export type FlavorDirection = typeof flavorDirections[number]
export const flavorDirectionNames: Record<FlavorDirection, string> = {
  balanced: '均衡', tart: '明亮酸味', sweet: '柔和甜味', bitter: '悠长苦味',
  spiced: '温热辛香', fresh: '轻盈清爽', round: '圆润醇厚',
}
export interface AdaptiveString {
  id: string
  labelZh: string
  labelEn: string
  suggestedIntensity: number | null
  /** In the sealed profile this is the guest’s expressive choice for this cup. */
  confirmedIntensity: number | null
  rationale: string
  flavorIntent: FlavorDirection[]
  source: 'AI' | 'USER' | 'LOCAL_FALLBACK'
}
export interface AdaptiveEmotionProfile {
  schemaVersion: 'adaptive-1'
  strings: AdaptiveString[]
}

type Stage = 'suggested' | 'confirmed' | 'draft'
function invalid(): never { throw new TypeError('无效的情绪弦资料。') }
function record(value: unknown, keys: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) invalid()
  return value as Record<string, unknown>
}
function shortText(value: unknown, max: number, allowEmpty = false) {
  if (typeof value !== 'string' || (!allowEmpty && !value) || value !== value.trim() ||
      value.length > max || /[\p{Cc}\p{Cf}]/u.test(value)) invalid()
  return value
}
function intensity(value: unknown) {
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 10) invalid()
  return value
}
function direction(value: unknown): FlavorDirection {
  const selected = flavorDirections.find(item => item === value)
  return selected ?? invalid()
}
const duplicateKey = (text: string) => text.normalize('NFKC').replace(/\s+/gu, '').toLowerCase()

export function parseAdaptiveProfile(value: unknown, stage: Stage): AdaptiveEmotionProfile {
  const envelope = record(value, ['schemaVersion', 'strings'])
  if (envelope.schemaVersion !== 'adaptive-1' || !Array.isArray(envelope.strings) ||
      envelope.strings.length > 6 || (stage !== 'draft' && !envelope.strings.length)) invalid()
  const ids = new Set<string>(), zhLabels = new Set<string>(), enLabels = new Set<string>()
  const strings = Array.from(envelope.strings, (raw): AdaptiveString => {
    const row = record(raw, ['id', 'labelZh', 'labelEn', 'suggestedIntensity', 'confirmedIntensity', 'rationale', 'flavorIntent', 'source'])
    const id = shortText(row.id, 48)
    const labelZh = shortText(row.labelZh, 32), labelEn = shortText(row.labelEn, 64)
    const zh = duplicateKey(labelZh), en = duplicateKey(labelEn)
    if (!/^[a-zA-Z0-9_-]+$/.test(id) || ids.has(id) || zhLabels.has(zh) || enLabels.has(en)) invalid()
    ids.add(id)
    zhLabels.add(zh)
    enLabels.add(en)
    const suggestedIntensity = intensity(row.suggestedIntensity)
    const confirmedIntensity = intensity(row.confirmedIntensity)
    const source = row.source
    if (source !== 'AI' && source !== 'USER' && source !== 'LOCAL_FALLBACK') invalid()
    if (source === 'AI' && suggestedIntensity === null) invalid()
    if (stage === 'suggested' && (source !== 'AI' || confirmedIntensity !== null)) invalid()
    if (stage === 'confirmed' && confirmedIntensity === null) invalid()
    const rationale = shortText(row.rationale, 160, stage !== 'suggested')
    if (!Array.isArray(row.flavorIntent) || row.flavorIntent.length < 1 || row.flavorIntent.length > 2) invalid()
    const flavorIntent = Array.from(row.flavorIntent, direction)
    if (new Set(flavorIntent).size !== flavorIntent.length || (flavorIntent.length > 1 && flavorIntent.includes('balanced'))) invalid()
    return { id, labelZh, labelEn, suggestedIntensity, confirmedIntensity, rationale, flavorIntent, source }
  })
  if (stage === 'confirmed' && !strings.some(row => (row.confirmedIntensity ?? 0) > 0)) invalid()
  return { schemaVersion: 'adaptive-1', strings }
}

/** Slot order breaks a tie. No classic emotion ID is assigned to an open label. */
export function leadAdaptiveString(profile: AdaptiveEmotionProfile): AdaptiveString | undefined {
  return profile.strings.reduce<AdaptiveString | undefined>((lead, current) =>
    !lead || (current.confirmedIntensity ?? 0) > (lead.confirmedIntensity ?? 0) ? current : lead, undefined)
}
