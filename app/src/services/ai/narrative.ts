/** Text-only envelope. No recipe field can be returned through this channel. */
export interface Narrative {
  name: string
  flavor: string
  inscription: string
  dialogue: string
}
/** The story can be titled before a recipe exists. Its flavor is measured at serving. */
export type CupDedication = Omit<Narrative, 'flavor'>

const limits = { name: 20, flavor: 64, inscription: 64, dialogue: 64 }
const disallowedProse = /[<>\x00-\x1f\d]|毫升|毫克|盎司|茶匙|汤匙|量匙|滴入|加入|添加|换成|倒入|摇匀|搅拌|治疗|治愈|疗效|抗抑郁|\b(?:add|pour|replace|stir|cure|treat|ml|oz)\b/iu

function parseProse<K extends keyof Narrative>(value: unknown, fields: readonly K[]): Pick<Narrative, K> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== fields.length) throw new Error('invalid prose fields')
  const data = value as Record<string, unknown>
  const clean = {} as Pick<Narrative, K>
  for (const key of fields) {
    const text = data[key]
    if (!Object.hasOwn(data, key) || typeof text !== 'string' || !text.trim() ||
        text.length > limits[key] || disallowedProse.test(text)) throw new Error('invalid prose')
    clean[key] = text.trim()
  }
  return clean
}

export function parseNarrative(value: unknown): Narrative {
  return parseProse(value, ['name','flavor','inscription','dialogue'])
}

export function parseCupDedication(value: unknown): CupDedication {
  return parseProse(value, ['name','inscription','dialogue'])
}

export async function requestNarrative(payload: object, signal: AbortSignal): Promise<Narrative> {
  const response = await fetch((import.meta.env.VITE_BARTENDER_API_ORIGIN || '') + '/api/bartender/narrative', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    credentials: 'omit', redirect: 'error', cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    body: JSON.stringify({ ...payload, consent: true, requestId: crypto.randomUUID() }),
  })
  if (!response.ok || response.headers.get('X-Bartender-Source') !== 'qwen') throw new Error('unavailable')
  return parseNarrative(await response.json())
}
