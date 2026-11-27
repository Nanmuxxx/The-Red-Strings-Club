import { flash, node } from '../../app/dom'
import { ingredients, toolLabels } from '../../domain/mixology/library'
import { axes } from '../../domain/mixology/types'
import { axisNames } from '../../engines/advanced'
import { emptyProfile, loadProfile, storeProfile, type PantryProfile } from './profile'
import './room.css'

const allergyNames: Record<string,string> = { milk: '牛奶', soy: '大豆', almond: '扁桃仁', oat: '燕麦', coconut: '椰子' }
const modes = { available: '有库存', frequent: '常用', disliked: '尽量避开', excluded: '明确排除' } as const
type Collection = keyof typeof modes
function checkbox(text: string, checked: boolean, change: (checked: boolean) => void) {
  const el = node('label', '', 'inventoryCheck')
  const input = node('input', '')
  input.type = 'checkbox'
  input.checked = checked
  input.onchange = () => change(input.checked)
  el.append(input, text)
  return el
}
function selectList(title: string, options: [string, string][]) {
  const label = node('label', title)
  const select = node('select', '')
  for (const [value, text] of options) {
    const option = node('option', text)
    option.value = value
    select.append(option)
  }
  label.append(select)
  return { label, select }
}
export function createPrivateRoom(requestAdult: (then: () => void) => void) {
  const room = node('dialog', '', 'license inventoryRoom')
  room.id = 'privatePantry'
  room.setAttribute('aria-labelledby', 'inventoryHeading')
  const header = node('header','')
  const title = node('h2','私人酒柜')
  title.id = 'inventoryHeading'
  const close = node('button','合上','word')
  close.setAttribute('aria-label', '合上')
  close.onclick = () => room.close()
  header.append(title, close)
  const body = node('div','','inventoryPages')
  const stock = node('section','')
  const settings = node('details','')
  settings.append(node('summary','工具、口味与过敏原'))
  const details = node('div','','inventorySettings')
  settings.append(details)
  const group = selectList('登记项目', Object.entries(modes))
  const cat = selectList('原料分类', [['all','全部分类'], ...[...new Set(ingredients.map(x => x.category))].map((v):[string,string]=>[v,v])])
  const onlySelected = node('input','')
  onlySelected.type = 'checkbox'
  const subset = node('label','','inventoryCheck')
  subset.append(onlySelected, '只看已选')
  const filters = node('div','','inventoryFilters')
  filters.append(group.label, cat.label, subset)
  const tally = node('p','','fine')
  const bins = node('div','','inventoryBins')
  stock.append(filters,tally,bins)
  const notice = node('p','库存与口味在调弦时按杯启用。明确排除和过敏原用于每次推荐。','fine')
  const save = node('button','保存到本机','solid')
  save.id = 'storePrivatePantry'
  const foot = node('footer','')
  foot.append(notice,save)
  body.append(stock,settings)
  room.append(header, body, foot)
  document.body.append(room)
  let draft: PantryProfile = emptyProfile()
  let expected: string | null = null
  let spirits = false
  function stockList() {
    const key = group.select.value as Collection
    const rows = ingredients.filter(item => (spirits || !item.alcoholic) &&
      (cat.select.value === 'all' || cat.select.value === item.category) &&
      (!onlySelected.checked || draft[key].includes(item.id)))
    tally.textContent = modes[key] + ' · ' + draft[key].length + ' 种'
    bins.replaceChildren(...rows.map(item => {
      const cell = checkbox(item.nameZh, draft[key].includes(item.id), on => {
        draft[key] = on ? [...draft[key],item.id] : draft[key].filter(id => id !== item.id)
        tally.textContent = modes[key] + ' · ' + draft[key].length + ' 种'
        if (onlySelected.checked) stockList()
      })
      cell.querySelector('input')!.value = item.id
      return cell
    }))
    if (!rows.length) bins.append(node('p','这一格还空着。','fine'))
  }
  group.select.onchange = onlySelected.onchange = stockList
  cat.select.onchange = () => {
    if (cat.select.value === '酒类' && !spirits) {
      cat.select.value = 'all'
      requestAdult(() => { spirits = true; cat.select.value = '酒类'; stockList() })
    } else stockList()
  }
  function fields() {
    details.replaceChildren()
    for (const [key,title,items] of [
      ['tools','手边工具',Object.entries(toolLabels)],
      ['allergens','过敏原', [...new Set(ingredients.flatMap(i=>i.allergens))].map(id=>[id,allergyNames[id] ?? id])],
    ] as const) {
      const field = node('fieldset','')
      field.append(node('legend',title))
      for (const [id,name] of items) field.append(checkbox(name,draft[key].includes(id),on=>{
        draft[key] = on ? [...draft[key],id] : draft[key].filter(v=>v!==id)
      }))
      details.append(field)
    }
    const tastes = node('fieldset','')
    tastes.append(node('legend','六维口味'))
    for (const key of axes) {
      const field = selectList(axisNames[key], [['-1','少些'],['0','随酒方'],['1','多些']])
      field.select.value = String(draft.tastePreferences[key] ?? 0)
      field.select.onchange = () => {
        const value = Number(field.select.value)
        if (value) draft.tastePreferences[key] = value
        else delete draft.tastePreferences[key]
      }
      tastes.append(field.label)
    }
    details.append(tastes, checkbox('启用酒柜时只推荐无酒精饮品',draft.zeroOnly,on=>{ draft.zeroOnly = on }),
      node('p','涉及过敏，请核对实物配料及交叉接触标示。','fine'))
  }
  save.onclick = async () => {
    save.disabled = true
    try {
      const persisted = await storeProfile(draft,expected)
      room.close()
      flash(persisted ? '已保存私人酒柜。' : '浏览器限制存储，酒柜仅在本次打开期间保留。')
    } catch (error) {
      notice.textContent = error instanceof Error && error.message.includes('另一页') ? error.message : '未能保存，原有酒柜保留。请检查浏览器存储。'
    } finally { save.disabled = false }
  }
  return () => {
    try {
      const current = loadProfile()
      draft = current.profile
      expected = current.raw
      notice.textContent = '库存与口味在调弦时按杯启用。明确排除和过敏原用于每次推荐。'
      cat.select.value = 'all'
      group.select.value = 'available'
      onlySelected.checked = false
      settings.open = false
      stockList()
      fields()
      room.showModal()
    } catch { flash('酒柜资料无法读取，已保留原始数据。') }
  }
}
