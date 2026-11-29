import { connection } from '../../connected/sync'
import { byId, flash, node } from '../../app/dom'
import { artGlass, drawBottle } from '../../art/glass'
import { menu } from '../../domain/catalog'
import { glassKey, leadLabel, stringLabels } from '../../integration/drink-strings'
import { ordering } from '../../domain/model'
import { flavorNotes, type AnyDrinkSpec } from '../../domain/mixology/spec'
import type { ArchiveRepository, ShelfItem } from '../../services/storage/archive'
import { backupArchive, blankAnnotation, maxArchiveBytes, parseBackup, shareDrink, type SavedDrink } from '../../services/storage/archive-format'
import { migrationPanel } from './upgrade'
import './shelf.css'

function action(label: string, run: () => void, cls = 'archive-button') {
  const button = node('button', label, cls)
  button.type = 'button'
  button.onclick = run
  return button
}
function field(text: string, control: HTMLElement) {
  const label = node('label', text, 'archive-field')
  label.append(control)
  return label
}
function checkbox(text: string, checked = false) {
  const control = node('input', '')
  control.type = 'checkbox'
  control.checked = checked
  const label = field(text, control)
  label.classList.add('archive-checkbox')
  return { label, control }
}
function select(label: string, values: [string, string][], current = '') {
  const el = node('select', '')
  el.setAttribute('aria-label', label)
  for (const [value, name] of values) el.add(new Option(name, value))
  el.value = current
  return { el, label: field(label, el) }
}
function timeOf(row: SavedDrink) {
  if (!row.createdAt) return '日期未记录'
  const date = new Date(row.createdAt)
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
}
function flavors(drink: AnyDrinkSpec) {
  return drink.schemaVersion === '1.0' ? drink.targetFlavor.notes : flavorNotes(drink.estimatedFlavor).split(' · ')
}
function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = node('a', '')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}
function modal(title: string) {
  const dialog = node('dialog', '', 'archive-dialog')
  dialog.setAttribute('aria-label', title)
  const close = action('关闭', () => dialog.close())
  const head = node('header', '')
  head.append(node('h3', title), close)
  dialog.append(head)
  document.body.append(dialog)
  dialog.onclose = () => dialog.remove()
  return dialog
}

export function createShelf(repository: ArchiveRepository, openSaved: (item: ShelfItem) => void,
  requestAdult: (proceed: () => void) => void, conflict: (drink: AnyDrinkSpec) => string | undefined = () => undefined) {
  let view: 'paper' | 'cabinet' = 'paper'
  let currentId = ''
  let adultArchive = false
  const filters = { q: '', month: '', string: '', ingredient: '', flavor: '', loved: false }

  function share(item: ShelfItem) {
    const dialog = modal('选择分享内容')
    const mode = select('本地 JSON 文件', [['recipe', '仅配方与步骤'], ['card', '另附风味与情绪弦'],
      ...(item.record.story ? [['story', '另附风味、情绪弦与已保存的故事'] as [string,string]] : [])], 'recipe')
    dialog.append(mode.label, node('p', '分享文件不含私人题记和标签。'),
      action('下载分享文件', () => {
        download('红弦酒单.json', shareDrink(item.record, mode.el.value as 'recipe' | 'card' | 'story'))
        dialog.close()
      }))
    dialog.showModal()
  }

  function edit(item: ShelfItem) {
    const dialog = modal('整理私人手记')
    const a = item.record.annotation ?? blankAnnotation()
    const inscription = node('textarea', '')
    inscription.value = a.inscription
    inscription.maxLength = 300
    const tags = node('input', '')
    tags.value = a.tags.join('，')
    const keep = checkbox('保留已保存的故事', true)
    dialog.append(field('私人题记', inscription), field('标签（以逗号分隔）', tags))
    if (item.record.story) dialog.append(keep.label)
    const status = node('p', '')
    status.setAttribute('role','status')
    const save = action('保存手记', async () => {
      save.disabled = true
      try {
        const list = [...new Set(tags.value.split(/[,，]/).map(t => t.trim()).filter(Boolean))]
        await repository.edit(item, { inscription: inscription.value, tags: list }, keep.control.checked)
        dialog.close()
        render()
      } catch (err) { status.textContent = err instanceof Error ? err.message : '未能保存手记。' }
      finally { save.disabled = false }
    })
    dialog.append(status, save)
    dialog.showModal()
  }

  function remake(item: ShelfItem) {
    const show = () => {
      const drink = item.record.drink
      const block = conflict(drink)
      if (block) { flash(block); return }
      const dialog = modal('照原方复做')
      const status = node('p', '')
      status.setAttribute('role', 'status')
      const instructions = [...drink.ingredients.map(p => p.name + '　' + p.amount + ' mL'), ...drink.steps]
      const checks = instructions.map(step => checkbox(step))
      for (const step of checks) step.control.onchange = () => {
        const done = checks.filter(check => check.control.checked).length
        status.textContent = done === checks.length ? '原方复做完成。' : '已完成 ' + done + ' / ' + checks.length
      }
      dialog.append(node('h4', drink.name), node('p', '依保存时的实倒量备料，做好一项就勾去一项。'), ...checks.map(c => c.label), status)
      dialog.showModal()
    }
    if (item.record.drink.category === 'cocktail') requestAdult(show)
    else show()
  }

  function dataDrawer() {
    const dialog = modal('本机收藏备份')
    const source = repository.list().items.filter(i => !i.legacyRow).map(i => i.record)
    const include = checkbox('导出时附上已保存的故事')
    const file = node('input','')
    file.type = 'file'
    file.accept = '.json,application/json'
    const preview = node('div','')
    file.onchange = async () => {
      preview.replaceChildren()
      const selected = file.files?.[0]
      if (!selected) return
      try {
        if (selected.size > maxArchiveBytes) throw Error('文件超过 8 MiB。')
        const incoming = parseBackup(await selected.text())
        const ids = new Set(repository.list().items.map(i => i.record.id))
        const add = incoming.filter(row => !ids.has(row.id)).length
        const attach = checkbox('导入备份附带的故事')
        preview.append(node('p', '可新增 ' + add + ' 张，已有编号跳过 ' + (incoming.length-add) + ' 张。'))
        if (incoming.some(row => row.story)) preview.append(attach.label)
        const submit = action('确认导入', async () => {
          submit.disabled = true
          try {
            const count = await repository.importRows(incoming, attach.control.checked)
            dialog.close()
            render()
            flash('已导入 ' + count + ' 张酒单。')
          } catch { preview.append(node('p', '导入未完成。请检查浏览器本地存储权限和可用空间。')) }
          finally { submit.disabled = false }
        })
        preview.append(submit)
      } catch (err) { preview.textContent = err instanceof SyntaxError ? '文件不是有效 JSON。' : err instanceof Error ? err.message : '无法读取备份。' }
    }
    dialog.append(node('p','完整备份含实倒配方、当次计算使用的口味和约束、题记与标签。请自行保管。'),
      include.label, action('下载收藏备份', () => download('红弦私人收藏.json', backupArchive(source, include.control.checked))),
      field('选择收藏备份文件', file), preview, migrationPanel(repository.migration, render))
    dialog.showModal()
  }

  function card(item: ShelfItem) {
    const row = item.record, d = row.drink, a = row.annotation ?? blankAnnotation()
    const paper = node('article', '', 'archive-slip')
    if (d.category === 'cocktail' && !adultArchive) {
      paper.append(node('h3', d.name), node('p', '含酒精藏单。打开配比前请确认已达到当地法定饮酒年龄。'),
        action('确认年龄并看酒单', () => requestAdult(() => { adultArchive = true; render() })))
      return paper
    }
    const head = node('header', '', 'archive-slip-head')
    head.append(node('span', 'The Red Strings Club'), node('small', timeOf(row)))
    const intro = node('div', '', 'archive-slip-intro')
    const text = node('div','')
    text.append(node('small', leadLabel(d) + '弦 · ' + (d.category === 'cocktail' ? '含酒精' : '无酒精')),
      node('h3', d.name), node('p', flavors(d).join(' · ')))
    const glass = node('div', '')
    artGlass(glass, { key: glassKey(d), alcohol: d.category === 'cocktail', story: '' }, d.ingredients)
    intro.append(text, glass)
    const parts = node('dl','', 'archive-parts')
    for (const p of d.ingredients) parts.append(node('dt',p.name), node('dd', p.amount + ' mL'))
    paper.append(head, intro)
    if (row.story) {
      const story = node('section', '', 'archive-story')
      story.append(node('h4', '这杯酒的故事'), node('p', row.story))
      paper.append(story)
    }
    paper.append(node('b','实际倒入　' + d.totalVolumeMl + ' mL'), parts)
    if (d.schemaVersion === '3.0') {
      const chord = node('ul', '', 'archive-strings')
      chord.setAttribute('aria-label', '出杯时确认的情绪弦')
      for (const string of stringLabels(d)) {
        chord.append(node('li', string.labelZh + ' · ' + string.labelEn + '　' + string.confirmedIntensity + '/10'))
      }
      paper.append(chord)
    }
    if (item.legacyRow) paper.append(node('p','旧版调弦记录 · 当年仅保存了输入，以下为初赛规则回放。'))
    if (a.tags.length) paper.append(node('p', a.tags.map(t => '＃' + t).join('　')))
    if (a.inscription) paper.append(node('p', a.inscription, 'archive-note'))
    const actions = node('div','', 'archive-actions')
    actions.append(action('看酒单　›', () => openSaved(item), 'ghost'))
    if (!item.legacyRow) {
      const fav = action(a.favorite ? '已喜爱' : '喜爱', async () => {
        try { await repository.edit(item,{ favorite: !a.favorite }); render() }
        catch (err) { flash(err instanceof Error ? err.message : '未能修改喜爱。') }
      })
      fav.setAttribute('aria-pressed',String(a.favorite))
      actions.append(fav, action('整理手记', () => edit(item)), action('照原方复做', () => remake(item)), action('分享酒单', () => share(item)))
    }
    const del = action('删除', async () => {
      const scope = connection.status().enabled ? '下次同步也会删除云端及其他设备的同一收藏。' : ''
      if (!confirm('从本机删除「' + d.name + '」及随附的故事？' + scope)) return
      try { await repository.remove(item); render() }
      catch (err) { flash(err instanceof Error ? err.message : '删除未完成，可以重试。') }
    })
    del.setAttribute('aria-label','删除酒单「' + d.name + '」')
    actions.append(del)
    paper.append(actions)
    return paper
  }

  function render() {
    const list = byId('list'), { items, incomplete } = repository.list()
    list.replaceChildren()
    byId('shelfTitle').textContent = '私人收藏馆'
    const controls = node('div','', 'archive-toolbar')
    const vintage = action('纸本档案', () => { view = 'paper'; render() })
    const cabinet = action('记忆陈列柜', () => { view = 'cabinet'; render() })
    vintage.setAttribute('aria-pressed', String(view === 'paper'))
    cabinet.setAttribute('aria-pressed', String(view === 'cabinet'))
    controls.append(vintage, cabinet, action('备份与导入', dataDrawer))
    list.append(controls)
    if (incomplete) list.append(node('p','部分本地记录无法读取。已保留原数据，可查看其余酒单。','fine'))
    if (!items.length) { list.append(node('p','你的酒单夹还是空的。出杯后点「收藏酒单」，就能把这一晚留下来。','archive-empty')); return }
    const search = node('input','')
    search.type = 'search'
    search.value = filters.q
    const details = node('details','','archive-filterbox')
    const panel = node('div','','archive-filters')
    details.append(node('summary','筛选藏单'), panel)
    const materials = new Map<string,string>()
    const emotions = new Set<string>()
    const months = new Set<string>(), notes = new Set<string>()
    for (const {record: row} of items) {
      if (row.createdAt) months.add(timeOf(row).slice(0,7))
      row.drink.ingredients.forEach(p => materials.set(p.ingredientId, p.name))
      const drink = row.drink
      if (drink.schemaVersion === '3.0') drink.confirmedEmotion.strings.forEach(s => emotions.add(s.labelZh))
      else emotions.add(leadLabel(drink))
      flavors(row.drink).forEach(n => notes.add(n))
    }
    const pairs = (values: Iterable<string>): [string,string][] => Array.from(values, v => [v,v])
    for (const [key, title, options] of [
      ['month','月份',pairs([...months].sort().reverse())], ['string','情绪弦',pairs(emotions)],
      ['ingredient','原料',[...materials]], ['flavor','风味',pairs(notes)],
    ] as [keyof Pick<typeof filters,'month'|'string'|'ingredient'|'flavor'>,string,[string,string][]][]) {
      const picker = select(title, [['','全部'], ...options], filters[key])
      picker.el.onchange = () => { filters[key] = picker.el.value; refresh() }
      panel.append(picker.label)
    }
    const loved = checkbox('只看喜爱', filters.loved)
    loved.control.onchange = () => { filters.loved = loved.control.checked; refresh() }
    panel.append(loved.label)
    const searchbar = node('div','','archive-searchbar')
    searchbar.append(field('查找酒名、标签或故事',search),details)
    const mount = node('div','')
    list.append(searchbar, mount)
    search.oninput = () => { filters.q = search.value; refresh() }
    function refresh() {
      const q = filters.q.trim().toLocaleLowerCase()
      const subset = items.filter(({record: r}) => {
        const d = r.drink, a = r.annotation ?? blankAnnotation(), f = flavors(d)
        const strings = d.schemaVersion === '3.0' ? stringLabels(d) : []
        const labels = strings.flatMap(s => [s.labelZh, s.labelEn])
        return (!filters.loved || a.favorite) && (!filters.month || timeOf(r).startsWith(filters.month)) &&
          (!filters.string || leadLabel(d) === filters.string || labels.includes(filters.string)) && (!filters.flavor || f.includes(filters.flavor)) &&
          (!filters.ingredient || d.ingredients.some(p => p.ingredientId === filters.ingredient)) &&
          [d.name, leadLabel(d), ...labels, r.story ?? '', a.inscription, ...a.tags, ...f, ...d.ingredients.map(p => p.name)].join(' ').toLocaleLowerCase().includes(q)
      })
      mount.replaceChildren()
      if (!subset.length) { mount.append(node('p','没有符合这些条件的酒单。','archive-empty')); return }
      const target = subset.find(i => i.record.id === currentId) ?? subset[0]
      currentId = target.record.id
      const ledger = node('div','',view === 'paper' ? 'archive-ledger' : 'archive-cabinet')
      const index = node('div','',view === 'paper' ? 'archive-index' : 'archive-specimens')
      let lastMonth = ''
      for (const item of subset) {
        const row = item.record, d = row.drink
        const when = timeOf(row), month = row.createdAt ? when.slice(0,7) : '旧藏'
        if (view === 'paper' && month !== lastMonth) { index.append(node('h3',month,'archive-month')); lastMonth = month }
        const pick = action('', () => { currentId = row.id; refresh(); mount.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true}) },
          'savedItem archive-pick')
        if (view === 'cabinet') {
          const canvas = node('canvas','')
          canvas.width = 64; canvas.height = 90
          canvas.setAttribute('aria-hidden','true')
          const ctx = canvas.getContext('2d')
          const palette = glassKey(d)
          if (ctx) drawBottle(ctx,32,87,ordering.indexOf(palette),menu[palette].color)
          pick.append(canvas)
        }
        pick.setAttribute('aria-pressed',String(row.id === currentId))
        pick.append(node('small', view === 'paper' && row.createdAt ? when.slice(8) : when), node('span', d.name + (row.annotation?.favorite ? ' ♥' : '')))
        index.append(pick)
      }
      ledger.append(index,card(target))
      mount.append(ledger)
    }
    refresh()
  }
  return { render, reset() {
    currentId = ''
    adultArchive = false
    Object.assign(filters,{ q:'', month:'', string:'', ingredient:'', flavor:'', loved:false })
    byId('list').replaceChildren()
  } }
}
