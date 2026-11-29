import { ordering } from '../../domain/model'
import { voices } from '../../domain/catalog'

export function stringColor(label: string) {
  let hash = 0
  for (const letter of label.normalize('NFKC')) hash = (hash * 31 + letter.codePointAt(0)!) >>> 0
  return voices[ordering[hash % ordering.length]].color
}
