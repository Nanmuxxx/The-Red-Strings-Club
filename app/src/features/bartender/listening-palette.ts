import type { AdaptiveEmotionProfile, AdaptiveString } from '../../domain/adaptive'

/** A conversation can offer more alternatives than fit on the physical instrument. */
export interface ListeningPalette {
  rows: AdaptiveString[]
  selected: Set<string>
  latest: Set<string>
  combined: boolean
}

const key = (label: string) => label.normalize('NFKC').replace(/\s+/gu, '').toLowerCase()

export function extendPalette(previous: ListeningPalette | null, response: AdaptiveEmotionProfile): ListeningPalette {
  const rows = [...previous?.rows ?? []]
  const selected = new Set(previous?.selected)
  const latest = new Set<string>()
  for (const incoming of response.strings) {
    const index = rows.findIndex(row => key(row.labelZh) === key(incoming.labelZh) || key(row.labelEn) === key(incoming.labelEn))
    if (index >= 0) {
      // Provider IDs are positional within one reply. Retain the first bilingual identity.
      const {id, labelZh, labelEn} = rows[index]
      rows[index] = {...incoming, id, labelZh, labelEn}
      latest.add(id)
    } else {
      const id = 'note-' + (rows.length + 1)
      rows.push({...incoming, id})
      latest.add(id)
      if (selected.size < 6) selected.add(id)
    }
  }
  return {rows, selected, latest, combined: previous !== null}
}

export function selectedProfile(palette: ListeningPalette): AdaptiveEmotionProfile {
  return {schemaVersion:'adaptive-1', strings:palette.rows.filter(row => palette.selected.has(row.id))}
}
