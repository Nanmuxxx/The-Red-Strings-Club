import { node } from '../app/dom'
import { voices } from '../domain/catalog'
import { axisNames } from '../engines/advanced'
import { loadProfile } from '../features/private-pantry/profile'
import type { ArchiveRepository } from '../services/storage/archive'
import { readMemory, writeMemory, eraseMemory } from './memory'
import { button, checkbox, field, group, note } from './member-fields'

type Confirm = (title: string, detail: string, action: () => void | Promise<void>) => void

export function memoryPage(archive: ArchiveRepository, confirm: Confirm, clearConversation: () => void, saved: (message: string) => void) {
  const page = node('div', '', 'member-pages')
  const before = readMemory()
  const entries = archive.list().items.filter(item => item.legacyRow === undefined)
  const taste = checkbox('允许使用酒柜里的口味偏好', before.allowTaste, 'memoryTaste')
  const pref = loadProfile().profile.tastePreferences
  const preferences = Object.entries(pref).map(([axis, value]) =>
    (axisNames[axis as keyof typeof axisNames] ?? axis) + ' ' + value).join(' · ')
  const habit = node('textarea', '')
  habit.maxLength = 120
  habit.rows = 2
  habit.id = 'memoryHabitText'
  habit.value = before.habit
  const allowHabit = checkbox('允许使用这条习惯', before.allowHabit, 'memoryHabit')
  const history = checkbox('允许使用所选酒单摘要', before.allowHistory, 'memoryHistory')
  const story = checkbox('允许发送所选故事的前 180 字', before.allowStory, 'memoryStory')

  function picker(kind: 'history' | 'story') {
    const control = node('select', '')
    control.id = kind === 'story' ? 'memoryStoryId' : 'memoryHistoryId'
    control.add(new Option('选择一张收藏', ''))
    for (const { record } of entries) {
      if (kind === 'story' && !record.story) continue
      const date = record.createdAt.slice(0, 10)
      control.add(new Option([record.drink.name, date].filter(Boolean).join(' · '), record.id))
    }
    control.value = (kind === 'story' ? before.storyId : before.historyId) ?? ''
    const excerpt = node('p', '', 'member-excerpt')
    const consent = kind === 'story' ? story : history
    function update() {
      const row = entries.find(item => item.record.id === control.value)?.record
      excerpt.textContent = row ? kind === 'story' ? row.story?.trim().slice(0,180) ?? ''
        : ['配方 ' + row.drink.schemaVersion, row.drink.category === 'cocktail' ? '含酒精' : '无酒精',
          voices[row.drink.confirmedEmotion.lead].label + '弦'].join(' · ') : '尚未选择酒单。'
      consent.input.disabled = !row
      if (!row) consent.input.checked = false
    }
    control.onchange = () => { consent.input.checked = false; update() }
    update()
    return { control, excerpt }
  }

  const h = picker('history'), s = picker('story')
  const save = button('保存记忆设置', () => {
    writeMemory({ allowTaste:taste.input.checked, allowHabit:allowHabit.input.checked && !!habit.value.trim(),
      habit:habit.value.trim(), allowHistory:history.input.checked && !!h.control.value, historyId:h.control.value || null,
      allowStory:story.input.checked && !!s.control.value, storyId:s.control.value || null })
    saved('记忆设置已存入本机。')
  }, 'memberSaveMemory', 'member-primary')
  page.append(note('授权适用于这台设备。你同意发送本次对话时，Isack 才能一并收到下方勾选的内容。'),
    group('口味偏好', note(preferences || '酒柜里还没有口味偏好。'), taste.label),
    group('我的习惯', field('写给酒保的小习惯（最多 120 字）', habit), allowHabit.label),
    group('历史酒单', field('选择可供回忆的酒单', h.control), h.excerpt, history.label),
    group('私人故事', field('选择附有故事的酒单', s.control), s.excerpt, story.label),
    save,
    group('收回记忆', button('删除本机 Isack 记忆', () => confirm('删除本机 Isack 记忆？',
      '将删除这条习惯、酒单选择及全部记忆授权。收藏中的酒单仍可查看。', () => { eraseMemory(); saved('本机记忆已删除。') }), 'memberEraseMemory'),
      button('清除当前对话', () => confirm('清除当前对话？', '本次对话与尚未收藏的调酒进度将被清除。',
        () => { clearConversation(); saved('当前对话已清除。') }), 'memberClearTalk')))
  return page
}
