import { node } from '../app/dom'
import { type ArchiveRepository } from '../services/storage/archive'
import { loadProfile } from '../features/private-pantry/profile'
import { createMemberAuth } from './member-auth'
import { button, field, group, download, note } from './member-fields'
import { eraseMemory } from './memory'
import { memoryPage } from './member-memory'
import { connection } from './sync'
import './member.css'

type Page = 'card'|'login'|'privacy'|'memory'|'data'|'sync'|'devices'
interface Options {
  trigger: HTMLButtonElement
  portable: boolean
  archive: ArchiveRepository
  clearConversation: () => void
  onIdentityChange: (previousId: string|null, nextId: string|null) => void
}

export function mountMember({ trigger, portable, archive, clearConversation, onIdentityChange }: Options) {
  const dialog = node('dialog', '', 'member-room')
  dialog.id = 'memberRoom'
  dialog.setAttribute('aria-labelledby','memberHeading')
  const head = node('header', '', 'member-head')
  const title = node('h2', '')
  title.id = 'memberHeading'
  title.tabIndex = -1
  const body = node('div', '', 'member-body')
  const status = node('p', '', 'member-status')
  status.setAttribute('role','status')
  const close = button('合上', () => dialog.close(), 'memberClose', 'member-link')
  head.append(title,close)
  dialog.append(head,body,status)
  document.body.append(dialog)
  trigger.setAttribute('aria-haspopup','dialog')
  trigger.setAttribute('aria-controls','memberRoom')

  let page: Page = 'card'
  let generation = 0
  let identityRevision = 0
  let confirmBox: HTMLDialogElement|null = null
  let preview: Awaited<ReturnType<typeof connection.preview>>|null = null
  let devices: { id: string; createdAt: string; expiresAt: string }[] = []
  let statusText: HTMLElement|null = null
  let conflictHost: HTMLElement|null = null

  const auth = createMemberAuth(portable, (before, after) => {
    const oldId = before?.user.id ?? null, nextId = after?.user.id ?? null
    if (oldId !== nextId) {
      ++identityRevision
      ++generation
      confirmBox?.close()
      preview = null
      devices = []
      status.textContent = ''
      connection.setMember(nextId)
      onIdentityChange(oldId,nextId)
      if (dialog.open) show('card')
      if (after?.mode === 'access') {
        try {
          const resume = sessionStorage.getItem('rsc-open-merge-after-login') === '1'
          sessionStorage.removeItem('rsc-open-merge-after-login')
          if (resume) queueMicrotask(() => {
            if (auth.session?.user.id !== nextId) return
            if (!dialog.open) dialog.showModal()
            show('sync')
            void getPreview().catch(() => report('暂未取得合并预览，请重试。'))
          })
        } catch { /* The member card still exposes the manual preview. */ }
      }
    } else if (dialog.open && page === 'card') draw()
  })

  function report(message: string) { status.textContent = message }
  const returnButton = (destination: Page = 'privacy') =>
    button(destination === 'card' ? '‹ 回到会员卡' : '‹ 回到隐私中心', () => show(destination), '', 'member-link')
  function actions(...buttons: HTMLElement[]) {
    const bar = node('div', '', 'member-actions')
    bar.append(...buttons)
    return bar
  }
  function run(label: string, id: string, task: () => void|Promise<void>, style = '') {
    const el = button(label, async () => {
      const current = identityRevision
      el.disabled = true
      try { await task() }
      catch (error) {
        if (dialog.open && current === identityRevision) report(error instanceof Error ? error.message : '这次操作没有完成。')
      } finally { el.disabled = false }
    }, id, style)
    return el
  }
  function confirm(caption: string, detail: string, operation: () => void|Promise<void>) {
    if (confirmBox?.open) return
    const box = node('dialog', '', 'member-room member-confirm')
    box.setAttribute('aria-labelledby','memberConfirmTitle')
    const wrap = node('div','','member-body')
    const heading = node('h2',caption)
    heading.id = 'memberConfirmTitle'
    const cancel = button('取消', () => box.close(), 'memberCancelAction')
    cancel.autofocus = true
    const yes = run('确认' + caption.replace(/[？?]$/u,''), 'memberConfirmAction', async () => {
      box.close()
      await operation()
    }, 'member-primary')
    wrap.append(heading,note(detail),actions(cancel,yes))
    box.append(wrap)
    box.onclose = () => { if (confirmBox === box) confirmBox = null; box.remove() }
    document.body.append(box)
    confirmBox = box
    box.showModal()
  }

  function show(next: Page) {
    page = next
    ++generation
    status.textContent = ''
    draw()
    body.scrollTop = 0
    title.focus({preventScroll:true})
  }
  function done(message: string) { draw(); report(message) }

  function card() {
    const user = auth.session?.user
    const paper = node('article', '', 'member-paper')
    const band = node('div', '', 'member-paper-head')
    band.append(node('span','The Red Strings Club','member-wordmark'),node('span',user ? 'MEMBER' : 'TRAVELER'))
    const foot = node('div', '', 'member-paper-foot')
    const strings = node('span','','member-strings')
    strings.setAttribute('aria-hidden','true')
    for (let i=0; i<6; i++) strings.append(node('i',''))
    foot.append(node('span',user ? 'NO. ' + user.id.slice(-8).toUpperCase() : 'GUEST', 'member-serial'),strings)
    paper.append(band,node('h3',user?.name || '旅客留座'),node('p',user ? '「欢迎回来。你的那一页，还在这里。」' : '「坐吧。你可以只留一杯酒的时间。」'),foot)
    body.append(paper)
    if (user) {
      body.append(note(auth.session?.mode === 'local-test' ? '本地测试会员 · 仅供这间测试酒馆使用。' : '私人会员档案'),
        actions(button('打开同步手册', () => show('sync'), 'memberOpenSync','member-primary'),
          button('隐私中心', () => show('privacy'), 'memberPrivacy')),
        run('退出会员，回到旅客档案','memberReturnGuest',logout,'member-link'))
    } else {
      if (!portable && auth.hasPendingLogout()) body.append(
        note('本机会员档案已锁定。联网后，档案室将核对并撤销对应设备的登录。'),
        run('核对退出状态','memberCheckLogout',async () => { await auth.refresh(); draw() }))
      const localGuest = portable || auth.mode === 'guest-only'
      body.append(note(localGuest ? '酒单和酒柜保存在当前浏览器。换设备时可在「我的酒单」备份与导入。' : '旅客的酒单留在本机。想在另一台设备找回收藏，可以登录后预览并确认同步。'),
        actions(button('继续旅客体验', () => dialog.close(), 'memberGuest','member-primary'),
          ...(!localGuest ? [button('使用会员身份', async () => {
            show('login')
            try { await auth.refresh() } catch (error) { report(error instanceof Error ? error.message : '无法连接会员服务。') }
            if (dialog.open && page === 'login') draw()
          }, 'memberLogin')] : [])),
        button('隐私中心', () => show('privacy'), 'memberPrivacy','member-link'))
    }
  }

  async function getPreview() {
    const ticket = generation, rev = identityRevision
    const result = await connection.preview()
    if (ticket !== generation || rev !== identityRevision || !dialog.open) return
    preview = result
    draw()
  }
  function login() {
    body.append(returnButton('card'))
    if (auth.mode === 'local-test') {
      body.append(group('选择本地测试会员', note('这两个身份只供合成数据验收。请勿在测试档案中填写个人资料。'),
        ...([['amber','琥珀'],['indigo','靛蓝']] as const).map(([alias,name]) =>
          run('使用' + name + '测试卡', alias === 'amber' ? 'memberAmber' : 'memberIndigo', async () => {
            await auth.login(alias)
            if (!auth.session || !dialog.open) return
            show('sync')
            await getPreview()
          }))))
    } else if (auth.mode === 'access') {
      const link = node('a','前往会员登录','member-button member-primary')
      link.href = '/api/club/access-login'
      link.onclick = () => {
        try { sessionStorage.setItem('rsc-open-merge-after-login','1') } catch { /* Manual preview remains available. */ }
      }
      body.append(note('在身份服务中完成登录后，返回酒馆查看合并预览。'),link)
    } else {
      body.append(note('连接档案室后，这里会出现可用的登录方式。'),
        run('重新连接', 'memberRetryLogin', async () => { await auth.refresh(); draw() }))
    }
  }

  function privacy() {
    const rows = archive.list()
    const directory = node('div', '', 'member-drawer')
    directory.append(button('本机收藏与数据', () => show('data'), 'memberData'),
      button('Isack 的记忆', () => show('memory'), 'memberMemory'))
    if (auth.session) directory.append(button('云端同步与备份', () => show('sync'), 'memberCloud'),
      run('会员资料与登录设备','memberDevices',async () => { show('devices'); await loadDevices() }))
    body.append(returnButton('card'),note('当前档案：' + (auth.session?.user.name || '本机旅客') + ' · ' + rows.items.length + ' 张收藏。'),
      directory)
  }

  function data() {
    const rows = archive.list(), profile = loadProfile().profile
    const list = node('ul', '', 'member-list')
    for (const item of rows.items) {
      const row = item.record
      const li = node('li','')
      li.append(node('strong',row.drink.name),note([row.createdAt.slice(0,10),row.story ? '含私人故事' : '无附加故事'].filter(Boolean).join(' · ')))
      if (row.story) li.append(button('删除私人故事', () => confirm('删除这张酒单的私人故事？',
        '仅清除本机附在这张酒单上的原文。',async () => { await archive.eraseStory(item); connection.eraseBackupStories(row.id); done('私人故事已删除。') })))
      li.append(button('删除这张收藏', () => confirm('删除这张收藏？', connection.status().enabled
        ? '本机酒单将删除，删除标记将在下次同步时送往其他设备。' : '本机酒单将删除；重新启用同步时请核对合并预览。',
        async () => { await archive.remove(item); done('收藏已删除。') })))
      list.append(li)
    }
    const source = auth.session ? '当前会员在本机的' : '本机旅客的'
    body.append(returnButton(),note('已保存 ' + rows.items.length + ' 张收藏、' + profile.available.length + ' 种现有原料及 ' +
      Object.keys(profile.tastePreferences).length + ' 项口味偏好。'),
      ...(rows.incomplete ? [note('有旧记录未能完整读取，请在收藏馆的备份与导入中查看。')] : []),
      group('我的收藏',rows.items.length ? list : note('还没有收藏。')),
      group('本地副本',run('导出收藏及偏好','memberExport',() => download('红弦收藏及偏好.json',connection.exportLocal())),
        button('清除本机档案', () => confirm('清除本机档案？',source + '收藏、酒柜、口味、记忆和同步备份都将删除。云端副本单独管理。',async () => {
          await connection.clearLocal(); eraseMemory(); clearConversation(); preview = null; done('本机档案已清除。')
        }), 'memberClearLocal')))
  }

  function paintStatus() {
    if (!dialog.open || page !== 'sync' || !statusText || !conflictHost) return
    const state = connection.status()
    statusText.textContent = (state.enabled ? '同步已开启' : '同步已暂停') + ' · ' + (navigator.onLine ? state.message : '当前离线，待重新联网。')
    conflictHost.replaceChildren()
    for (const item of state.conflicts) {
      const describe = (choice:'local'|'cloud') => choice === 'local' ? '本机版本' : '云端版本'
      conflictHost.append(group('待处理：' + item.label,note('本机：' + item.local),note('云端：' + item.remote),
        ...(['local','cloud'] as const).map(choice => button('保留' + describe(choice), () =>
          confirm('保留' + describe(choice) + '？', '将此版本用于该条记录，并同步你的选择。',async () => {
            await connection.resolve(item.kind,item.id,choice); done('已保存冲突处理结果。')
          })))))
    }
  }
  function sync() {
    const state = connection.status()
    body.append(returnButton())
    statusText = node('p', '', 'member-note')
    statusText.setAttribute('role','status')
    statusText.id = 'memberSyncStatus'
    conflictHost = node('div','','member-pages')
    conflictHost.id = 'memberConflicts'
    body.append(statusText,conflictHost)
    paintStatus()
    if (!state.enabled) {
      body.append(note('同步包括实倒酒方、题记、标签、喜爱标记及酒柜口味。原始故事、AI 对话和记忆授权留在本机。'),
        run('查看合并预览','memberPreview',getPreview))
      if (preview) {
        const { localArchives,cloudArchives,localPantry,cloudPantry,collisions,guestPantryConflict } = preview
        const pantry = node('select','')
        pantry.add(new Option('选择要保留的酒柜',''))
        pantry.add(new Option('保留旅客酒柜','guest'))
        pantry.add(new Option('保留会员本机酒柜','member'))
        body.append(group('合并预览',note('本机待核对 ' + localArchives + ' 张收藏' + (localPantry ? '，含酒柜与偏好。' : '，未保存酒柜。')),
          ...(preview.legacyLocalOnly ? [note('另有 ' + preview.legacyLocalOnly + ' 条初赛输入记录仅保留在原设备。')] : []),
          note('云端已有 ' + cloudArchives + ' 张收藏' + (cloudPantry ? '，含酒柜与偏好。' : '，未保存酒柜。')),
          note('同编号需核对 ' + collisions + ' 项。确认后先保存本机恢复副本，再合并数据。'),
          ...(guestPantryConflict ? [field('旅客与会员本机的酒柜不同',pantry)] : []),
          run('确认合并并开启同步','memberConfirm',async () => {
            const choice = pantry.value
            if (guestPantryConflict && choice !== 'guest' && choice !== 'member') throw Error('请先选择要合并的酒柜。')
            await connection.confirm(choice === 'guest' || choice === 'member' ? choice : undefined); preview = null; done('已处理合并请求。')
          },'member-primary'),button('暂不合并', () => { preview = null; show('card'); report('已保留本机旅客档案。') },'memberDecline')))
      }
    } else {
      body.append(actions(run('立即同步','memberSync',async () => { await connection.sync(); done(connection.status().message) },'member-primary'),
        run('暂停同步','memberPause',async () => { await connection.pause(); preview = null; done('同步已暂停。') })))
    }
    if (connection.backup()) body.append(group('合并前的本机副本',
      note('此本地副本可能包含已选择保存在收藏中的私人故事。请自行保管下载文件。'),
      run('下载恢复副本','memberBackup',() => { const raw = connection.backup(); if (raw) download('红弦合并恢复副本.json',raw) }),
      button('从副本恢复',() => confirm('从本机副本恢复？','恢复将修改本机会员档案。请先导出需要另存的收藏。',async () => {
        await connection.restoreBackup(); preview = null; done('已处理本机恢复副本。')
      }),'memberRestore')))
    body.append(group('云端数据',button('删除云端收藏与酒柜',() => confirm('删除云端收藏与酒柜？',
      '本机副本保留，同步暂停。其他设备同步时会收到删除标记。',async () => {
        await connection.clearCloud(); preview = null; done('云端收藏与酒柜已删除。')
      }), 'memberClearCloud')))
  }
  async function logout() {
    await auth.logout()
    show('card')
    report('已回到旅客档案。')
  }
  async function loadDevices() {
    const ticket = generation
    const reply = await auth.authorized<{devices: typeof devices}>('devices')
    if (ticket === generation && dialog.open) { devices = reply.devices; draw() }
  }
  function devicePage() {
    const session = auth.session
    if (!session) { body.append(returnButton('card')); return }
    const name = node('input','')
    name.id = 'memberName'
    name.value = session.user.name
    name.maxLength = 40
    const list = node('ul','','member-list')
    for (const device of devices) {
      const current = device.id === session.deviceId
      const li = node('li','')
      li.append(node('strong',current ? '本设备' : '其他设备'),note('编号 ' + device.id.slice(-8) + ' · 登录于 ' + new Date(device.createdAt).toLocaleString()))
      if (!current) li.append(button('撤销此设备', () => confirm('撤销此设备？','这台设备下次访问会员资料时需要重新登录。',async () => {
        await auth.authorized('revoke',{ deviceId:device.id }); await loadDevices(); report('已撤销该设备。')
      })))
      list.append(li)
    }
    body.append(returnButton(),group('私人资料',field('会员称呼',name),
      run('保存称呼','memberSaveName',async () => {
        if (!name.value.trim()) throw Error('请填写会员称呼。')
        await auth.authorized('profile',{ name:name.value.trim() }); await auth.refresh(); done('称呼已保存。')
      })),
      group('登录设备',list,run('刷新列表','memberReloadDevices',loadDevices)),
      group('退出或注销',run('退出登录','memberLogout',logout),button('注销会员账户', () => confirm('注销会员账户？','将删除当前账户、云端收藏、已登录设备和本机会员档案。旅客原件仍在本机。',async () => {
        await auth.authorized('delete-account',{confirm:true})
        try { await connection.clearLocal(); eraseMemory() } finally { auth.forget() }
        show('card'); report('会员账户已注销。')
      }),'memberDeleteAccount')))
  }
  function draw() {
    statusText = conflictHost = null
    body.replaceChildren()
    title.textContent = {card:'酒馆会员卡',login:'出示会员卡',privacy:'隐私中心',memory:'Isack 的记忆',data:'本机收藏与数据',sync:'同步手册',devices:'会员资料与设备'}[page]
    try {
      switch (page) {
        case 'card': card(); break
        case 'login': login(); break
        case 'privacy': privacy(); break
        case 'memory': body.append(returnButton(),memoryPage(archive,confirm,clearConversation,done)); break
        case 'data': data(); break
        case 'sync': sync(); break
        case 'devices': devicePage(); break
      }
    } catch { body.replaceChildren(returnButton('card'),note('暂时无法读取这份本机档案。请检查浏览器的存储权限。')) }
  }
  window.addEventListener('connected-status',paintStatus)
  window.addEventListener('offline',paintStatus)
  window.addEventListener('online',paintStatus)
  dialog.onclose = () => {
    ++generation
    preview = null
    devices = []
    confirmBox?.close()
    body.replaceChildren()
    status.textContent = ''
    statusText = conflictHost = null
    if (trigger.closest('dialog') && !trigger.closest('dialog')?.open)
      document.getElementById('houseNav')?.focus({preventScroll:true})
  }
  trigger.onclick = () => {
    trigger.closest('dialog')?.close()
    if (!dialog.open) dialog.showModal()
    show('card')
  }
  if (!portable) void auth.refresh().catch(() => {})
}
