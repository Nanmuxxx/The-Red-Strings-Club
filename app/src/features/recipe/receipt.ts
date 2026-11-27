import { flavorNotes, type AnyDrinkSpec } from '../../domain/mixology/spec'
import { byId, node } from '../../app/dom'
import { artGlass } from '../../art'
import {
  chordInfo,
  menu,
  ordering,
  tunedExtras,
  voices,
  type Entry,
} from '../../engines'

export interface Receipt {
  id: string
  drink: AnyDrinkSpec
  story: string
  from: 'mix' | 'shelf'
}

export function receiptDetails({ drink, story }: Receipt) {
  const entry: Entry = {
    story,
    key: drink.confirmedEmotion.lead,
    chord: drink.confirmedEmotion.levels,
    alcohol: drink.category === 'cocktail',
  }
  const advanced = drink.schemaVersion === '2.0'
  const base = menu[entry.key]
  const title = entry.alcohol ? '鸡尾酒' : '无酒精特调'
  return {
    entry,
    heading: advanced ? voices[entry.key].label : base.feeling,
    storyLine: story ? '“' + story + '”' : drink.storySummary,
    flavor: advanced ? drink.narrative?.flavor ?? '估计风味 · ' + flavorNotes(drink.estimatedFlavor) : drink.targetFlavor.notes.join(' · '),
    subtitle: advanced && drink.narrative ? drink.narrative.inscription + '　' + drink.narrative.dialogue : '',
    chord: chordInfo(entry)?.summary ?? '',
    reason: advanced ? drink.explanation.join(' ') : [base.reason,tunedExtras(entry,base).how].filter(Boolean).join(' '),
    equipment: advanced ? drink.equipment.join('、') + '　·　实倒 ' + drink.totalVolumeMl + ' mL' : '玻璃杯、量匙、长勺　·　约 3 分钟',
    category: title,
  }
}

export function renderReceipt(current: Receipt) {
  const { drink, from } = current
  const { entry, heading, storyLine, flavor, chord, reason, category, equipment, subtitle } =
    receiptDetails(current)
  artGlass(byId('largeGlass'), entry, drink.ingredients)
  byId('drinkName').textContent = drink.name
  byId('drinkFlavor').textContent = flavor
  byId('receiptStory').textContent = storyLine
  byId('chordReceipt').textContent = chord
  byId('reason').textContent = [subtitle,reason].filter(Boolean).join('　')
  byId('recipeHeading').textContent = category + '　/　' + heading
  byId('recipeNo').textContent =
    'SLIP No. 0' + (1 + ordering.indexOf(entry.key))
  byId('equipment').textContent = equipment
  const ingredients = drink.ingredients.map((p) => [p.name, p.amount + ' mL'])
  if (drink.schemaVersion === '1.0') ingredients.push(['冰块','半杯'])
  byId('ingredients').replaceChildren(
    ...ingredients.map(([name, quantity]) => {
      const row = node('div', '', 'ingredient')
      row.append(node('span', name), node('b', quantity))
      return row
    }),
  )
  byId('steps').replaceChildren(...drink.steps.map((s) => node('li', s)))
  byId('swap').textContent = drink.alternatives.length ? (drink.schemaVersion === '2.0' ? '实倒记录　' : '手边替换　') + drink.alternatives.join(' ') : ''
  byId('allergens').textContent = drink.allergenNotes.join(' ')
  byId('backMood').textContent =
    from === 'shelf' ? '‹　我的酒单' : '‹　回到调酒台'
  byId('drinkName').focus({ preventScroll: true })
}
