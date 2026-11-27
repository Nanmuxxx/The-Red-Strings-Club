import { byId, node } from '../../app/dom'
import { artGlass } from '../../art'
import {
  chordInfo,
  menu,
  ordering,
  tunedExtras,
  type DrinkSpec,
  type Entry,
} from '../../engines'

export interface Receipt {
  id: string
  drink: DrinkSpec
  story: string
  from: 'mix' | 'shelf'
}

export function receiptDetails({ drink, story }: Receipt) {
  const entry: Entry = {
    story,
    key: drink.baseRecipeId,
    chord: drink.confirmedEmotion.levels,
    alcohol: drink.category === 'cocktail',
  }
  const base = menu[entry.key]
  return {
    entry,
    base,
    storyLine: story ? '“' + story + '”' : drink.storySummary,
    flavor: drink.targetFlavor.notes.join(' · '),
    chord: chordInfo(entry)?.summary ?? '',
    reason: [base.reason, tunedExtras(entry, base).how]
      .filter(Boolean)
      .join(' '),
    category: entry.alcohol ? '鸡尾酒' : '无酒精特调',
  }
}

export function renderReceipt(current: Receipt) {
  const { drink, from } = current
  const { entry, base, storyLine, flavor, chord, reason, category } =
    receiptDetails(current)
  artGlass(byId('largeGlass'), entry, drink.ingredients)
  byId('drinkName').textContent = drink.name
  byId('drinkFlavor').textContent = flavor
  byId('receiptStory').textContent = storyLine
  byId('chordReceipt').textContent = chord
  byId('reason').textContent = reason
  byId('recipeHeading').textContent = category + '　/　' + base.feeling
  byId('recipeNo').textContent =
    'SLIP No. 0' + (1 + ordering.indexOf(entry.key))
  byId('equipment').textContent = '玻璃杯、量匙、长勺　·　约 3 分钟'
  const ingredients = drink.ingredients.map((p) => [p.name, p.amount + ' mL'])
  byId('ingredients').replaceChildren(
    ...[...ingredients, ['冰块', '半杯']].map(([name, quantity]) => {
      const row = node('div', '', 'ingredient')
      row.append(node('span', name), node('b', quantity))
      return row
    }),
  )
  byId('steps').replaceChildren(...drink.steps.map((s) => node('li', s)))
  byId('swap').textContent = '手边替换　' + drink.alternatives.join(' ')
  byId('allergens').textContent = drink.allergenNotes.join(' ')
  byId('backMood').textContent =
    from === 'shelf' ? '‹　我的酒单' : '‹　回到调酒台'
  byId('drinkName').focus({ preventScroll: true })
}
