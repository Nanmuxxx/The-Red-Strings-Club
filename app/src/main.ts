import { scopedKey } from './connected/scope'
import { mountMember } from './connected/member'
import { conversationMemory, isMemoryStorageKey } from './connected/memory'
import { initHouse } from './app/house'
import { historicalConflict, profileKey } from './features/private-pantry/profile'
import { brand } from './app/brand'
import { createConversation } from './features/bartender/conversation'
import { byId, flash } from './app/dom'
import { createScenes, type Scene } from './app/scenes'
import { initArt } from './art'
import type { AnyDrinkSpec } from './domain/mixology/spec'
import { createCupTitle, titleReceipt } from './features/recipe/cup-title'
import { createNaming } from './features/recipe/naming'
import { foley, initAudio } from './features/audio'
import { createTuner } from './features/emotion-strings'
import { createShelf } from './features/archive/shelf'
import { createBench } from './features/mixology'
import { exportReceipt } from './features/recipe/export'
import { renderReceipt, type Receipt } from './features/recipe/receipt'
import {
  archiveKey,
  createArchive,
  type ShelfItem,
} from './services/storage/archive'

document.title = brand.name + ' ' + brand.englishName + ' · 情绪酒单'
const archive = createArchive()
let current: Receipt | null = null
let lastCup: Receipt | null = null
let returnFromShelf: Scene = 'club'
let adult = false
let afterAgeCheck: (() => void) | null = null
function requestAdult(proceed: () => void) {
  if (adult) {
    proceed()
    return
  }
  afterAgeCheck = proceed
  byId('ageGate').showModal()
}
byId('ageCancel').onclick = () => {
  afterAgeCheck = null
  byId('ageGate').close()
}
byId('ageGate').oncancel = () => {
  afterAgeCheck = null
}
byId('ageConfirm').onclick = () => {
  adult = true
  byId('ageGate').close()
  const proceed = afterAgeCheck
  afterAgeCheck = null
  proceed?.()
}

const scenes = createScenes((previous) => {
  if (previous === 'result') naming.close()
  if (previous === 'mix') bench.stop()
  if (previous === 'club') conversation.leave()
})
function showClub() {
  if (scenes.active !== 'club') foley('door')
  scenes.enter('club')
  conversation.enter()
}

let authorizedSummary = ''
const naming = createNaming(() => { if (current) renderReceipt(current) })

const cupTitle = createCupTitle((title, pending) => {
  const heading = document.getElementById('tuneCupName')!
  heading.hidden = !title && !pending
  heading.textContent = title?.name ?? (pending ? 'Isack 正在题名…' : '')
  if (scenes.active === 'mix') bench.refreshTitle()
  if (title && scenes.active === 'result' && current?.from === 'mix' && !byId('keepStory').disabled) {
    const titled = titleReceipt(current.drink, title)
    if (titled !== current.drink) {
      current.drink = titled
      renderReceipt(current)
    }
  }
})

function paintSave() {
  if (!current) return
  const saved =
    current.from === 'shelf' ||
    archive.list().items.some((item) => item.record.id === current?.id)
  byId('save').textContent = saved ? '已收藏 · 打开酒单夹' : '收藏酒单'
  if (saved) naming.close()
  const checkbox = byId('keepStory')
  checkbox.disabled = saved
  if (checkbox.parentElement) checkbox.parentElement.hidden = saved
}
function showReceipt(receipt: Receipt) {
  current = receipt
  const imageStory = document.querySelector<HTMLInputElement>('#pngStory')!
  const imageNote = document.querySelector<HTMLInputElement>('#pngNote')!
  imageStory.checked = imageNote.checked = false
  imageStory.disabled = !receipt.story
  scenes.enter('result')
  byId('keepStory').checked = false
  foley('paper')
  renderReceipt(receipt)
  naming.open(receipt, authorizedSummary, conversation.onlineAvailable)
  paintSave()
}
function finish(drink: AnyDrinkSpec, story: string) {
  if (!tuner.isPlanCurrent()) {
    resumeTuning()
    flash('酒柜条件已更新，请确认这张新酒方。')
    return
  }
  if (!lastCup || lastCup.drink.id !== drink.id || lastCup.story !== story) {
    lastCup = { drink: titleReceipt(drink, cupTitle.current), story, from: 'mix', id: crypto.randomUUID() }
  }
  foley('glass')
  showReceipt(lastCup)
}

const bench = createBench(finish, () => cupTitle.current?.name)
const tuner = createTuner((entry, plan) => {
  scenes.enter('mix')
  bench.open(entry, plan)
}, requestAdult)
function forgetDrink() {
  current = lastCup = null
  authorizedSummary = ''
  cupTitle.reset()
  tuner.reset()
  bench.reset()
  byId('echoTune').textContent = ''
  byId('receiptStory').textContent = ''
}
byId('rejectStrings').addEventListener('click', cupTitle.reject)
byId('restoreStrings').addEventListener('click', cupTitle.restore)
const conversation = createConversation((text, start, language, summary, consent) => {
  current = lastCup = null
  authorizedSummary = summary
  scenes.enter('tune')
  tuner.open(text, start, language)
  cupTitle.open(consent, tuner.previewForNaming)
}, forgetDrink, () => conversationMemory(archive))
function resumeTuning() {
  scenes.enter('tune')
  tuner.resume()
}
byId('edit').onclick = () => {
  showClub()
  byId('story').focus()
}
byId('backChoice').onclick = resumeTuning
byId('backMood').onclick = () => {
  if (current?.from === 'shelf') showShelf()
  else {
    scenes.enter('mix')
    bench.resume()
  }
}
byId('again').onclick = () => {
  forgetDrink()
  conversation.reset()
  showClub()
}

function openSaved(item: ShelfItem) {
  const entry = item.record
  const open = () =>
    showReceipt({
      id: entry.id,
      drink: entry.drink,
      story: entry.story ?? '',
      from: 'shelf',
    })
  if (entry.drink.category === 'cocktail') requestAdult(open)
  else open()
}
const shelf = createShelf(archive, openSaved, requestAdult, historicalConflict)
window.addEventListener('connected-records', () => {
  if (scenes.active === 'shelf') shelf.render()
  else if (scenes.active === 'result' && current?.from === 'shelf') {
    const saved = archive.list().items.find(item => item.record.id === current!.id)
    if (saved) showReceipt({ ...current, drink:saved.record.drink, story:saved.record.story ?? '' })
    else showShelf()
  } else if (scenes.active === 'result') paintSave()
})
function showShelf() {
  if (
    scenes.active !== 'shelf' &&
    !(scenes.active === 'result' && current?.from === 'shelf')
  )
    returnFromShelf = scenes.active
  byId('leaveShelf').textContent = {
    club: '回到吧台',
    tune: '回到调弦',
    mix: '回到调酒台',
    result: '回到这杯酒单',
    shelf: '回到吧台',
  }[returnFromShelf]
  scenes.enter('shelf')
  shelf.render()
  byId('shelfTitle').focus({ preventScroll: true })
}
byId('savedNav').onclick = showShelf
byId('leaveShelf').onclick = () => {
  if (returnFromShelf === 'mix' && !tuner.isPlanCurrent()) resumeTuning()
  else if (returnFromShelf === 'mix') {
    scenes.enter('mix')
    bench.resume()
  } else if (returnFromShelf === 'tune') resumeTuning()
  else if (returnFromShelf === 'result' && lastCup) showReceipt(lastCup)
  else showClub()
}
byId('barNav').onclick = showClub
byId('save').onclick = () => {
  const receipt = current
  if (!receipt) return
  if (
    receipt.from === 'shelf' ||
    archive.list().items.some((item) => item.record.id === receipt.id)
  ) {
    showShelf()
    return
  }
  const attach = byId('keepStory').checked
  byId('save').disabled = true
  try {
    const persisted = archive.save(
      receipt.id,
      receipt.drink,
      attach ? receipt.story : undefined,
    )
    flash(
      persisted
        ? '已收进「我的酒单」。'
        : '本次会话已收好。下载酒单图可永久留存。',
    )
    paintSave()
  } catch {
    flash('酒单未保存。请返回调酒台重新出杯。')
  } finally {
    byId('save').disabled = false
  }
}
byId('export').onclick = () => {
  if (current) exportReceipt(current, {
    includeStory: document.querySelector<HTMLInputElement>('#pngStory')!.checked,
    includeNote: document.querySelector<HTMLInputElement>('#pngNote')!.checked,
  })
}
window.addEventListener('storage', (e) => {
  const key = scopedKey(e.key)
  if (key === undefined || (key && !key.startsWith(archiveKey + ':') && key !== 'red-strings-recipes-v1'))
    return
  if (scenes.active === 'shelf') showShelf()
  if (scenes.active === 'result') paintSave()
})

function checkPantry() {
  if (scenes.active === 'mix' && !tuner.isPlanCurrent()) {
    resumeTuning()
    flash('酒柜已更新，请重新确认酒方。')
  }
}
window.addEventListener('pantry-updated', checkPantry)
window.addEventListener('storage', e => { if (!e.key || scopedKey(e.key) === profileKey) checkPantry() })
initHouse({
  club:showClub,
  strings:() => { if (tuner.ready) resumeTuning(); else byId('manualTune').click() },
  mix:() => { if (tuner.ready) { resumeTuning(); byId('toMix').click() } },
  canMix:() => tuner.ready && !byId('toMix').disabled,
  archive:showShelf,
  pantry:tuner.openPrivateRoom,
})

byId('credits').onclick = () => {
  byId('licenseBody').textContent = byId('fontLicenses').textContent
  byId('license').showModal()
}
byId('closeCredits').onclick = () => byId('license').close()
function clearPrivateConversation() {
  naming.close()
  forgetDrink()
  conversation.reset()
  showClub()
}
function refreshMemory() {
  cupTitle.reset()
  authorizedSummary = ''
  naming.close()
  conversation.memoryChanged()
}
window.addEventListener('isack-memory-changed', refreshMemory)
window.addEventListener('storage', event => {
  const key = scopedKey(event.key)
  if (key !== undefined && isMemoryStorageKey(key)) refreshMemory()
})
mountMember({
  trigger: document.querySelector<HTMLButtonElement>('#memberNav')!,
  archive, portable: import.meta.env.MODE === 'portable' || location.protocol === 'file:',
  clearConversation: clearPrivateConversation,
  onIdentityChange(previous: string | null) {
    afterAgeCheck = null
    adult = false
    for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) {
      if (dialog.id !== 'memberRoom') dialog.close()
    }
    clearPrivateConversation()
    shelf.reset()
    // Drop retained canvases, dialog drafts and event closures from the previous member.
    if (previous !== null) location.reload()
  },
})
initAudio()
showClub()
void initArt().then(() => {
  if (scenes.active === 'tune') tuner.redraw()
  if (scenes.active === 'mix') bench.redraw()
})
