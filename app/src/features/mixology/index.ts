import { byId, flash, node, reduced } from '../../app/dom'
import {
  buildDrinkSpec,
  chordInfo,
  menu,
  recipeData,
  type Entry,
  type DrinkSpec,
  type MixingSession,
} from '../../engines'
import { foley } from '../audio'
import { drawBench, mixLayout } from './bench'

interface Pour {
  index: number
  pointerId: number
  timer: number
  held: boolean
}

export function createBench(finish: (spec: DrinkSpec, story: string) => void) {
  let session: MixingSession = {
    entry: { story: '', key: 'spark', alcohol: false },
    items: [],
    amounts: [],
  }
  let gesture: Pour | null = null
  let tap: { index: number; target: number } | null = null
  let frame = 0
  let signature = ''

  function render(time = 0) {
    const { items, amounts } = session
    drawBench(
      items,
      amounts,
      tap?.index ?? (gesture?.held ? gesture.index : -1),
      time,
    )
    byId('amounts').replaceChildren(
      ...items.map(([name, ml], i) => {
        const line = node('span', name + ' ')
        line.append(node('em', amounts[i] + ' / ' + ml + ' mL'))
        return line
      }),
    )
    byId('take').disabled =
      !amounts.length || amounts.some((v) => v < 1) || !!tap || !!gesture
  }

  function stop(completeTap = false) {
    cancelAnimationFrame(frame)
    if (gesture) clearTimeout(gesture.timer)
    if (tap && completeTap) session.amounts[tap.index] = tap.target
    tap = null
    gesture = null
    if (session.items.length) render()
  }

  function limit(index: number) {
    return Math.min(200, Math.round(session.items[index][1] * 1.5))
  }

  function measure(index: number) {
    stop(true)
    const { items, amounts } = session
    const standard = items[index][1],
      from = amounts[index]
    const target = Math.min(limit(index), from < standard ? standard : from + 5)
    if (target === from) {
      flash('这瓶已到本杯上限。')
      return
    }
    tap = { index, target }
    foley('pour')
    const start = performance.now()
    function tick(now: number) {
      const fraction = reduced() ? 1 : Math.min(1, (now - start) / 540)
      amounts[index] = Math.round(from + (target - from) * fraction)
      if (fraction >= 1) stop()
      else {
        render(now)
        frame = requestAnimationFrame(tick)
      }
    }
    frame = requestAnimationFrame(tick)
    render()
  }

  function press(e: PointerEvent, index: number, button: HTMLButtonElement) {
    if (e.button !== 0 || !e.isPrimary) return
    stop(true)
    const { items, amounts } = session
    button.setPointerCapture(e.pointerId)
    gesture = {
      index,
      pointerId: e.pointerId,
      held: false,
      timer: window.setTimeout(() => {
        if (!gesture) return
        gesture.held = true
        foley('pour')
        const start = performance.now(),
          original = amounts[index]
        function stream(now: number) {
          amounts[index] = Math.min(
            limit(index),
            Math.max(
              original + 1,
              Math.round(original + ((now - start) * items[index][1]) / 1350),
            ),
          )
          render(now)
          if (amounts[index] < limit(index))
            frame = requestAnimationFrame(stream)
        }
        frame = requestAnimationFrame(stream)
      }, 255),
    }
    render()
  }

  function open(entry: Entry) {
    stop(true)
    const next = JSON.stringify([
      entry.story,
      entry.key,
      entry.alcohol,
      entry.chord,
    ])
    if (next !== signature) {
      signature = next
      const items: MixingSession['items'] = buildDrinkSpec(
        entry,
        'recommended',
      ).ingredients.map((p) => [p.name, p.amount])
      session = { entry, items, amounts: items.map(() => 0) }
    }
    const drink = menu[entry.key]
    byId('mixTitle').textContent =
      'Isack 的酒方 · ' + (entry.alcohol ? '鸡尾酒' : '无酒精')
    byId('mixSpeech').textContent = drink.name + '　/　' + drink.feeling
    byId('mixReason').textContent = [
      chordInfo(entry)?.summary,
      recipeData(entry).how || drink.reason,
    ]
      .filter(Boolean)
      .join('　')
    const { items } = session
    const layout = mixLayout(items.length)
    byId('bottleArea').replaceChildren(
      ...items.map(([name, ml], i) => {
        const button = node('button', '', 'bottleTouch')
        button.style.left = (layout.centers[i] / layout.w) * 100 + '%'
        button.setAttribute(
          'aria-label',
          '倒入' + name + '，建议 ' + ml + ' 毫升',
        )
        button.title = '倒入' + name
        button.onpointerdown = (e) => press(e, i, button)
        button.onpointerup = (e) => {
          if (gesture?.pointerId !== e.pointerId || gesture.index !== i) return
          const held = gesture.held
          stop()
          if (!held) measure(i)
        }
        button.onpointercancel = button.onlostpointercapture = (e) => {
          if (gesture?.pointerId === e.pointerId) stop()
        }
        button.onclick = (e) => {
          if (e.detail === 0) measure(i)
        }
        button.oncontextmenu = (e) => e.preventDefault()
        return button
      }),
    )
    render()
    byId('mixSpeech').focus({ preventScroll: true })
  }

  byId('resetMix').onclick = () => {
    stop()
    session.amounts.fill(0)
    render()
    flash('换了一杯新冰。')
  }
  function serve() {
    const finalDrink = buildDrinkSpec(
      { ...session.entry, amounts: session.amounts },
      'final',
    )
    finish(finalDrink, session.entry.story)
  }
  byId('take').onclick = () => {
    if (!byId('take').disabled) serve()
  }
  byId('standard').onclick = () => {
    stop()
    session.amounts = session.items.map((item) => item[1])
    render()
    serve()
  }
  window.addEventListener('resize', () => {
    if (!byId('mix').hidden) render()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  })
  return {
    open,
    stop,
    resume: () => open(session.entry),
    reset: () => {
      stop()
      signature = ''
      session = {
        entry: { story: '', key: 'spark', alcohol: false },
        items: [],
        amounts: [],
      }
    },
    redraw: render,
  }
}
