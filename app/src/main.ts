import { brand } from './app/brand'
import { byId, flash, reduced } from './app/dom'
import { createScenes, type Scene } from './app/scenes'
import { initArt } from './art'
import { examples, type DrinkSpec } from './engines'
import { foley, initAudio } from './features/audio'
import { createTuner } from './features/emotion-strings'
import { renderShelf } from './features/archive/shelf'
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

const greeting = '坐吧。今天，哪一刻还留在你心里？'
let speechTimer = 0
const scenes = createScenes((previous) => {
  if (previous === 'mix') bench.stop()
  clearInterval(speechTimer)
})
function showClub() {
  scenes.enter('club')
  clearInterval(speechTimer)
  const line = byId('line')
  byId('speech').setAttribute('aria-label', greeting + '。点击立即显示全文')
  let count = reduced() ? greeting.length : 1
  line.textContent = greeting.slice(0, count)
  if (count < greeting.length)
    speechTimer = window.setInterval(() => {
      line.textContent = greeting.slice(0, ++count)
      if (count >= greeting.length) clearInterval(speechTimer)
    }, 37)
}
byId('speech').onclick = () => {
  clearInterval(speechTimer)
  byId('line').textContent = greeting
}

function paintSave() {
  if (!current) return
  const saved =
    current.from === 'shelf' ||
    archive.list().items.some((item) => item.record.id === current?.id)
  byId('save').textContent = saved ? '已收藏 · 打开酒单夹' : '收藏酒单'
  const checkbox = byId('keepStory')
  checkbox.disabled = saved
  if (checkbox.parentElement) checkbox.parentElement.hidden = saved
}
function showReceipt(receipt: Receipt) {
  current = receipt
  scenes.enter('result')
  byId('keepStory').checked = false
  renderReceipt(receipt)
  paintSave()
}
function finish(drink: DrinkSpec, story: string) {
  if (!lastCup || lastCup.drink.id !== drink.id || lastCup.story !== story) {
    lastCup = { drink, story, from: 'mix', id: crypto.randomUUID() }
  }
  foley('glass')
  showReceipt(lastCup)
}

const bench = createBench(finish)
const tuner = createTuner((entry) => {
  scenes.enter('mix')
  bench.open(entry)
}, requestAdult)
function startTuning() {
  const text = byId('story').value.trim()
  if (!text) {
    byId('storyError').textContent = '写一句话，或选一个故事。'
    byId('story').focus()
    return
  }
  scenes.enter('tune')
  tuner.open(text)
}
function countStory() {
  byId('count').textContent = byId('story').value.length + ' / 180'
  byId('storyError').textContent = ''
}
byId('story').oninput = countStory
for (const button of document.querySelectorAll<HTMLButtonElement>(
  '[data-example]',
)) {
  button.onclick = () => {
    byId('story').value = examples[Number(button.dataset.example)]
    countStory()
    startTuning()
  }
}
byId('toMood').onclick = startTuning
byId('edit').onclick = () => {
  showClub()
  byId('story').focus()
}
byId('backChoice').onclick = startTuning
byId('backMood').onclick = () => {
  if (current?.from === 'shelf') showShelf()
  else {
    scenes.enter('mix')
    bench.resume()
  }
}
byId('again').onclick = () => {
  byId('story').value = ''
  current = lastCup = null
  tuner.reset()
  bench.reset()
  countStory()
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
  renderShelf(archive.list(), openSaved, async (item) => {
    await archive.remove(item)
    showShelf()
  })
  byId('shelfTitle').focus({ preventScroll: true })
}
byId('savedNav').onclick = showShelf
byId('leaveShelf').onclick = () => {
  if (returnFromShelf === 'mix') {
    scenes.enter('mix')
    bench.resume()
  } else if (returnFromShelf === 'tune') startTuning()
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
  if (current) exportReceipt(current)
}
window.addEventListener('storage', (e) => {
  if (
    e.key &&
    !e.key.startsWith(archiveKey + ':') &&
    e.key !== 'red-strings-recipes-v1'
  )
    return
  if (scenes.active === 'shelf') showShelf()
  if (scenes.active === 'result') paintSave()
})

byId('credits').onclick = () => {
  byId('licenseBody').textContent = byId('fontLicenses').textContent
  byId('license').showModal()
}
byId('closeCredits').onclick = () => byId('license').close()
initAudio()
showClub()
void initArt().then(() => {
  if (scenes.active === 'tune') tuner.redraw()
  if (scenes.active === 'mix') bench.redraw()
})
