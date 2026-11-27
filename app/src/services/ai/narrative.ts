/** Text-only envelope. No recipe field can be returned through this channel. */
export interface Narrative {
  name: string
  flavor: string
  inscription: string
  dialogue: string
}
export function parseNarrative(value: unknown): Narrative {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid prose')
  const v = value as Record<string, unknown>
  const limits = { name: 20, flavor: 64, inscription: 64, dialogue: 64 }
  if (Object.keys(v).length !== 4) throw new Error('invalid fields')
  const clean = {} as Narrative
  for (const k of Object.keys(limits) as (keyof Narrative)[]) {
    const t = v[k]
    if (
      typeof t !== 'string' ||
      !t.trim() ||
      t.length > limits[k] ||
      /[<>\x00-\x1f\d]|毫升|毫克|盎司|茶匙|汤匙|量匙|滴入|加入|添加|换成|倒入|摇匀|搅拌|治疗|治愈|疗效|抗抑郁|\b(?:add|pour|replace|stir|cure|treat|ml|oz)\b/iu.test(
        t,
      )
    )
      throw new Error('invalid prose')
    clean[k] = t.trim()
  }
  return clean
}
