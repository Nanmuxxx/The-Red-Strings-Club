/** Session and wire format for open emotional expression. Flavor directions are house art choices. */
export const ADAPTIVE_MAPPING_VERSION = 'adaptive-flavor/1.0' as const
export const COCKTAIL_MAPPING_VERSION = 'adaptive-cocktail/1.1' as const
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
  /** A tentative invitation is silent until the guest explicitly plays it. Session only. */
  stance?: 'possible'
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
    const tentative = raw !== null && typeof raw === 'object' && Object.hasOwn(raw, 'stance')
    const row = record(raw, [...(tentative ? ['stance'] : []), 'id', 'labelZh', 'labelEn', 'suggestedIntensity', 'confirmedIntensity', 'rationale', 'flavorIntent', 'source'])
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
    if (tentative && (row.stance !== 'possible' || source !== 'AI' || stage === 'confirmed')) invalid()
    if (source !== 'AI' && source !== 'USER' && source !== 'LOCAL_FALLBACK') invalid()
    if (source === 'AI' && suggestedIntensity === null) invalid()
    if (stage === 'suggested' && (source !== 'AI' || confirmedIntensity !== null)) invalid()
    if (stage === 'confirmed' && confirmedIntensity === null) invalid()
    const rationale = shortText(row.rationale, 160, stage !== 'suggested')
    if (!Array.isArray(row.flavorIntent) || row.flavorIntent.length < 1 || row.flavorIntent.length > 2) invalid()
    const flavorIntent = Array.from(row.flavorIntent, direction)
    if (new Set(flavorIntent).size !== flavorIntent.length || (flavorIntent.length > 1 && flavorIntent.includes('balanced'))) invalid()
    return { ...(tentative ? { stance: 'possible' as const } : {}), id, labelZh, labelEn, suggestedIntensity, confirmedIntensity, rationale, flavorIntent, source }
  })
  if (stage === 'confirmed' && !strings.some(row => (row.confirmedIntensity ?? 0) > 0)) invalid()
  return { schemaVersion: 'adaptive-1', strings }
}

/** Slot order breaks a tie. No classic emotion ID is assigned to an open label. */
export function leadAdaptiveString(profile: AdaptiveEmotionProfile): AdaptiveString | undefined {
  return profile.strings.reduce<AdaptiveString | undefined>((lead, current) =>
    !lead || (current.confirmedIntensity ?? 0) > (lead.confirmedIntensity ?? 0) ? current : lead, undefined)
}

/** Starting palettes for hand-named strings. Match whole labels: 摇摆不定 and 坚定
 * must never share an intent just because their last character is the same. */
const housePalettes: ReadonlyArray<[string, FlavorDirection[]]> = [
  ['欢乐 喜悦 高兴 开心 欢喜 幸福 雀跃 替人高兴 joy happy happiness delight', ['sweet', 'fresh']],
  ['兴奋 振奋 惊喜 意外之喜 兴致勃勃 excitement thrilled surprise', ['fresh', 'tart']],
  ['成就感 骄傲 自豪 满足 满足感 pride accomplishment satisfaction', ['round', 'sweet']],
  ['感激 感谢 感恩 感动 温柔 温暖 亲近 珍惜 心疼自己 tenderness warmth gratitude', ['sweet', 'round']],
  ['眷恋 怀念 思念 不舍 留恋 惆怅 longing nostalgia wistful', ['round', 'bitter']],
  ['平静 安心 安宁 安定 放松 释然 宁静 peace calm relief', ['fresh', 'round']],
  ['好奇 期待 盼望 憧憬 好奇心 curiosity anticipation hope', ['fresh', 'spiced']],
  ['勇气 决心 坚定 坚持 毅力 坚韧 决意 courage resolve determination persistence perseverance', ['spiced', 'round']],
  ['紧张 焦虑 忐忑 不安 慌乱 轻微慌乱 担忧 anxiety anxious nervous', ['tart', 'spiced']],
  ['愤怒 气愤 生气 恼火 烦躁 烦闷 anger frustration irritation', ['spiced', 'bitter']],
  ['不甘 不甘心 不服气 甘心不下 defiance', ['bitter', 'spiced']],
  ['委屈 憋屈 心里发酸 resentment hurt', ['tart', 'round']],
  ['眼红 嫉妒 妒忌 jealousy jealous', ['tart', 'bitter']],
  ['羡慕 艳羡 欣羡 envy envious', ['tart', 'sweet']],
  ['自责 自咎 愧疚 内疚 guilt remorse self-blame', ['bitter', 'round']],
  ['遗憾 懊悔 后悔 regret', ['round', 'tart']],
  ['痛苦 痛惜 煎熬 心痛 刺痛 anguish heartache pain', ['bitter', 'tart']],
  ['羞耻 羞愧 难为情 shame', ['spiced', 'tart']],
  ['无力 无力感 无助 沮丧 helplessness powerlessness', ['bitter']],
  ['欣慰 宽慰 如释重负 relieved', ['round', 'fresh']],
  ['释怀 原谅 和解 reconciliation forgiveness', ['round', 'sweet']],
  ['孤寂 孤单 lonesome', ['bitter', 'round']],
  ['自在 独处的自在 自由 自得 freedom ease', ['fresh']],
  ['敬佩 钦佩 敬意 admiration respect', ['round', 'spiced']],
  ['戒备 警惕 提防 wariness guarded', ['tart', 'fresh']],
  ['难过 悲伤 悲痛 心酸 失落 失望 sadness grief disappointment', ['bitter', 'tart']],
  ['孤独 寂寞 空落落 空虚 想家 loneliness homesick', ['bitter', 'round']],
  ['疲惫 倦意 疲倦 心累 倦怠 tired fatigue exhaustion', ['round']],
  ['迟疑 犹豫 迷茫 困惑 不确定 尴尬 羞涩 hesitation confusion embarrassment', ['tart', 'fresh']],
]
const byEmotion = new Map(housePalettes.flatMap(([labels, intent]) =>
  labels.split(' ').map(label => [label, intent] as const)))

export function suggestFlavorIntent(label: string): FlavorDirection[] {
  return [...(byEmotion.get(label.normalize('NFKC').trim().toLowerCase()) ?? ['balanced'])]
}
