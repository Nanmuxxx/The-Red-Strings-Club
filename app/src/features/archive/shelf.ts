import { byId, flash, node } from '../../app/dom'
import type { ShelfItem } from '../../services/storage/archive'

export function renderShelf(
  { items, incomplete }: { items: ShelfItem[]; incomplete: boolean },
  openSaved: (item: ShelfItem) => void,
  removeItem: (item: ShelfItem) => Promise<void>,
) {
  const list = byId('list')

  list.replaceChildren()
  if (incomplete)
    list.append(
      node('p', '部分本地记录无法读取。已保留原数据，可查看其余酒单。', 'fine'),
    )
  if (!items.length)
    list.append(
      node(
        'p',
        '你的酒单夹还是空的。出杯后点「收藏酒单」，就能把这一晚留下来。',
        'fine',
      ),
    )
  for (const item of items) {
    const row = node('div', '', 'savedItem')
    const label = node('div', '')
    const drink = item.record.drink
    label.append(
      node('strong', drink.name),
      node(
        'small',
        (drink.category === 'cocktail' ? '鸡尾酒' : '无酒精') +
          ' · ' +
          drink.storySummary,
      ),
    )
    const open = node('button', '看酒单　›', 'ghost')
    open.onclick = () => openSaved(item)
    const remove = node('button', '删除', 'word')
    remove.setAttribute('aria-label', '删除酒单「' + drink.name + '」')
    remove.onclick = async () => {
      if (!confirm('从本机删除「' + drink.name + '」及随附的故事？')) return
      try {
        await removeItem(item)
      } catch {
        flash('删除未完成，可以重试。')
      }
    }
    row.append(label, open, remove)
    list.append(row)
  }
}
