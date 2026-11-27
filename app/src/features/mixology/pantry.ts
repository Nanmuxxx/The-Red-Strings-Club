import { byId, node } from '../../app/dom'
import { ingredients, recipes, toolLabels } from '../../domain/mixology/library'
import type { Axis } from '../../domain/mixology/types'
import { freshPantry, ingredientName, type PantrySettings } from './plan'

const tastes: [Axis, string, string, string][] = [
  ['sweetness', '甜度', '少甜', '偏甜'],
  ['acidity', '酸度', '柔和', '偏酸'],
  ['freshness', '清爽度', '少些清凉', '更清爽'],
  ['body', '醇厚度', '轻盈', '浓郁'],
  ['bitterness', '苦味', '少苦', '喜欢苦味'],
  ['spice', '辛香', '少辛香', '突出辛香'],
]
const labels: Record<string, string> = {
  milk: '牛奶', soy: '大豆', almond: '扁桃仁', oat: '燕麦', coconut: '椰子',
  ...toolLabels,
}
function option(value: string, label: string) {
  const o = node('option', label)
  o.value = value
  return o
}

export function createPantry(onApply: (value: PantrySettings) => void) {
  const dialog = byId('quickPantry')
  let draft: PantrySettings = freshPantry()
  let includeSpirits = false

  function ingredientPicker(container: HTMLDivElement, key: 'available' | 'excluded', title: string) {
    const ids = draft.constraints[key] ?? []
    const select = node('select', '')
    select.id = key + 'Ingredient'
    select.append(option('', '选择原料…'))
    for (const item of ingredients) {
      if (!ids.includes(item.id) && (includeSpirits || !item.alcoholic))
        select.append(option(item.id, item.nameZh))
    }
    const caption = node('label', title)
    caption.htmlFor = select.id
    select.onchange = () => {
      if (!select.value) return
      draft.constraints[key] = [...ids, select.value]
      ingredientPicker(container, key, title)
      container.querySelector('select')?.focus()
    }
    const row = node('div', '', 'pickerLine')
    row.append(caption, select)
    const chips = node('div', '', 'ingredientChips')
    for (const id of ids) {
      const remove = node('button', ingredientName(id) + ' ×')
      remove.setAttribute('aria-label', '移除' + ingredientName(id))
      remove.onclick = () => {
        draft.constraints[key] = ids.filter(value => value !== id)
        ingredientPicker(container, key, title)
        container.querySelector('select')?.focus()
      }
      chips.append(remove)
    }
    container.replaceChildren(row, chips)
  }

  function checks(container: HTMLDivElement, values: string[], selected: string[], key: 'allergens' | 'tools') {
    container.replaceChildren(...values.map(id => {
      const label = node('label', '')
      const input = node('input', '')
      input.type = 'checkbox'
      input.value = id
      input.checked = selected.includes(id)
      input.onchange = () => {
        const checked = draft.constraints[key] ?? []
        draft.constraints[key] = input.checked ? [...checked, id] : checked.filter(item => item !== id)
      }
      label.append(input, labels[id] ?? id)
      return label
    }))
  }

  function render() {
    byId('preferenceFields').replaceChildren(...tastes.map(([axis, caption, less, more]) => {
      const label = node('label', caption)
      const select = node('select', '')
      select.id = 'taste-' + axis
      select.append(option('0', '随酒方'), option('-1', less), option('1', more))
      select.value = String(draft.preferences[axis] ?? 0)
      select.onchange = () => {
        const value = Number(select.value)
        if (value) draft.preferences[axis] = value
        else delete draft.preferences[axis]
      }
      label.append(select)
      return label
    }))
    const { available, excluded, tools, allergens } = draft.constraints
    byId('limitPantry').checked = available !== undefined
    byId('availablePicker').hidden = available === undefined
    if (available) ingredientPicker(byId('availablePicker'), 'available', '手边有')
    ingredientPicker(byId('excludedPicker'), 'excluded', '排除')
    const allergenIds = [...new Set(ingredients.flatMap(item => item.allergens))]
    checks(byId('allergenFields'), allergenIds, allergens, 'allergens')
    byId('limitTools').checked = tools !== undefined
    byId('toolFields').hidden = tools === undefined
    if (tools) checks(byId('toolFields'), [...new Set(recipes.flatMap(item => item.tools))], tools, 'tools')
    byId('clearPantry').disabled = !available && !excluded.length && !tools && !allergens.length &&
      !Object.keys(draft.preferences).length
  }
  byId('limitPantry').onchange = () => {
    if (byId('limitPantry').checked) draft.constraints.available = []
    else delete draft.constraints.available
    render()
  }
  byId('limitTools').onchange = () => {
    if (byId('limitTools').checked) draft.constraints.tools = []
    else delete draft.constraints.tools
    render()
  }
  byId('clearPantry').onclick = () => { draft = freshPantry(); render() }
  // Keep reset reachable after a single control changes, without rebuilding focused controls.
  dialog.onchange = () => { byId('clearPantry').disabled = false }
  byId('closePantry').onclick = () => dialog.close()
  byId('applyPantry').onclick = () => {
    onApply(draft)
    dialog.close()
  }
  return (value: PantrySettings, alcohol: boolean) => {
    draft = structuredClone(value)
    includeSpirits = alcohol
    render()
    dialog.showModal()
  }
}
