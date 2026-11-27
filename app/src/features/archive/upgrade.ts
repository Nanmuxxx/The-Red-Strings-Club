import { node } from '../../app/dom'
import type { archiveMigration } from '../../services/storage/archive-migration'

export function migrationPanel(migration: ReturnType<typeof archiveMigration>, refreshShelf: () => void) {
  const details = node('details', '', 'archive-upgrade')
  const summary = node('summary','旧收藏升级与恢复')
  const body = node('div','')
  const status = node('p','')
  status.setAttribute('role','status')
  details.append(summary, body, status)
  function command(name: string, callback: () => Promise<string>) {
    const button = node('button',name,'archive-button')
    button.type = 'button'
    button.onclick = async () => {
      button.disabled = true
      try { status.textContent = await callback(); refreshShelf() }
      catch (err) { status.textContent = err instanceof Error ? err.message : '操作未完成。原始备份保留，可重试或恢复。' }
      finally { button.disabled = false; paint() }
    }
    return button
  }
  function paint() {
    body.replaceChildren()
    try {
      const saved = migration.backup()
      if (saved) {
        body.append(node('p','本机保有迁移前的逐字备份，包括当时保存的故事。旧酒单 ' + saved.rows.length + ' 张，隔离记录 ' + saved.quarantine.length + ' 份。'),
          command('继续已确认的升级',async () => '本次已升级 ' + await migration.migrate(saved) + ' 张。'),
          command('从迁移备份恢复', async () => {
            if (!confirm('恢复仍与升级结果一致的酒单？之后新增、删除或编辑过的收藏会保留。')) return '已取消恢复。'
            const result = await migration.restore(saved)
            return '已恢复 ' + result.restored + ' 张，保留后续更改 ' + result.retained + ' 张。'
          }),
          command('移除本机迁移备份',async () => {
            if (!confirm('永久移除迁移备份及隔离副本？现有收藏会保留。')) return '已保留备份。'
            await migration.discard(saved)
            return '已移除迁移备份。'
          }))
        return
      }
      const plan = migration.preview()
      body.append(node('p','可升级旧收藏 ' + plan.rows.length + ' 张，待隔离 ' + plan.quarantine.length + ' 份。初赛调弦输入继续原样保留，缺失的原始酒单无法补录。'))
      if (plan.rows.length || plan.quarantine.length)
        body.append(command('备份并升级本机收藏', async () => {
          if (!confirm('在本机保存旧收藏与隔离记录的完整原文备份，再给可读快照添加版本与空手记？备份可能含此前保存的故事。')) return '已取消升级。'
          return '备份已写入，本次升级 ' + await migration.migrate(plan) + ' 张。'
        }))
    } catch { body.append(node('p','无法读取本机迁移备份。现有存储已保留。')) }
  }
  details.ontoggle = () => { if (details.open) paint() }
  return details
}
