import { projectArtFrame } from '../../integration/art-frame'
import { setArtPose } from '../../art/stage-runtime'
import { byId, flash, node, reduced } from '../../app/dom'
import {
  buildDrinkSpec,
  chordInfo,
  menu,
  recipeData,
  type Entry,
  type MixingSession,
} from '../../engines'
import { endPourSound, foley } from '../audio'
import { drawBench, mixLayout } from './bench'
import { assess, availableSubstitutes } from '../../engines/advanced'
import { buildAdaptiveSpec, buildAdvancedSpec, type AnyDrinkSpec } from '../../domain/mixology/spec'
import type { Assessment, MixLine } from '../../domain/mixology/types'
import { ingredientName, type BenchPlan } from './plan'
import { createFlavorMeter } from './meter'

interface Pour {
  index: number
  pointerId: number
  timer: number
  held: boolean
}

export function createBench(finish: (spec: AnyDrinkSpec, story: string) => void, cupName: () => string | undefined) {
  let session: MixingSession = {
    entry: { story: '', key: 'spark', alcohol: false },
    items: [],
    amounts: [],
  }
  let gesture: Pour | null = null
  let tap: { index: number; target: number } | null = null
  let frame = 0
  let signature = ''
  let plan: BenchPlan = { mode: 'legacy' }
  let lines: MixLine[] = []
  let assessment: Assessment | null = null
  let previousAmounts: number[] | null = null
  const drawMeter = createFlavorMeter()
  const amountRows: { value: HTMLElement; excess: HTMLElement; drain: HTMLButtonElement; add: HTMLButtonElement }[] = []
  const swapFields: HTMLSelectElement[] = []

  function updateAssessment() {
    if (plan.mode !== 'advanced') return
    for (const [index, line] of lines.entries()) line.ml = session.amounts[index]
    assessment = assess(plan.candidate, lines, plan.constraints, 'receipt')
    drawMeter(plan.candidate.target, assessment.estimated, assessment.totalMl)
    const partial = lines.some(line => !line.ml)
    const active = !!tap || !!gesture
    let help = ''
    if (assessment.totalMl && !active) {
      if (assessment.valid) help = '可以写酒方了，按杯中实量记录。'
      else if (partial) help = '还差' + session.items.filter((_, i) => !session.amounts[i]).map(([name]) => name).join('、') + '。轻点酒瓶即可补到建议量。'
      else help = assessment.issues[0] ?? ''
    }
    byId('mixCheck').hidden = !help
    if (byId('mixCheck').textContent !== help) byId('mixCheck').textContent = help
    byId('practice').hidden = assessment.valid || active || assessment.totalMl === 0
    byId('adjustMix').hidden = active || partial || lines.every((line, i) => line.ml === session.items[i][1])
    for (const field of swapFields) {
      const index = Number(field.dataset.index)
      field.disabled = active || session.amounts[index] > 0
      field.title = field.disabled ? '倒空这项原料后可以换瓶。' : ''
    }
  }

  function render(time = 0) {
    const { items, amounts } = session
    updateAssessment()
    const view = plan.mode === 'advanced' && assessment ? projectArtFrame(plan.candidate, assessment, lines) : undefined
    drawBench(
      items,
      amounts,
      tap?.index ?? (gesture?.held ? gesture.index : -1),
      time,
      view,
    )
    for (const [i, row] of amountRows.entries()) {
      const [name, suggested] = items[i]
      const amount = amounts[i]
      const step = drainStep(i)
      const extra = amount - suggested
      const feedback = extra > 0 ? '多出 ' + extra + ' mL' : ''
      if (row.excess.textContent !== feedback) row.excess.textContent = feedback
      row.excess.hidden = !feedback
      row.value.textContent = amount + ' / ' + suggested + ' mL'
      row.drain.textContent = '倒出 ' + step + ' mL'
      row.drain.setAttribute('aria-label', '倒出' + name + ' ' + step + ' 毫升')
      row.drain.disabled = amount === 0 || !!gesture || !!tap
      row.add.disabled = amount >= limit(i) || !!gesture || !!tap
    }
    byId('undoPour').hidden = !previousAmounts
    byId('undoPour').disabled = !!tap || !!gesture
    const ready = plan.mode === 'advanced' ? assessment?.valid : amounts.length > 0 && amounts.every(ml => ml >= 1)
    byId('take').disabled = !!tap || !!gesture || !ready
  }

  function stop(completeTap = false) {
    cancelAnimationFrame(frame)
    if (gesture) clearTimeout(gesture.timer)
    if (tap && completeTap) session.amounts[tap.index] = tap.target
    if (tap || gesture?.held) {
      endPourSound()
      foley('bottle')
      setArtPose('polishing')
    }
    tap = null
    gesture = null
    if (session.items.length) render()
  }

  function limit(index: number) {
    const ml = session.items[index][1]
    if (plan.mode === 'advanced') return Math.round(ml * 1.5)
    return Math.min(200, Math.round(ml * 1.5))
  }

  function drainStep(index: number) {
    const amount = session.amounts[index]
    const over = amount - session.items[index][1]
    return Math.min(5, over > 0 ? over : amount || 5)
  }

  function measure(index: number) {
    stop(true)
    const { items, amounts } = session
    const standard = items[index][1],
      from = amounts[index]
    const target = Math.max(from, standard)
    if (target === from) {
      flash(from >= limit(index) ? '这瓶已到本杯上限。' : '已达到建议量。想多加一点，可以补 1 mL。')
      return
    }
    previousAmounts = [...amounts]
    tap = { index, target }
    setArtPose('listening')
    foley('pour')
    const start = performance.now()
    function tick(now: number) {
      // The first animation frame can be stamped before the pointer event.
      const elapsed = Math.max(0, now - start)
      const fraction = reduced() ? 1 : Math.min(1, elapsed / 340)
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
        const original = amounts[index]
        const suggested = items[index][1]
        const ceiling = original < suggested ? suggested : limit(index)
        if (original >= ceiling) return
        previousAmounts = [...amounts]
        const rate = original < suggested ? Math.min(36, Math.max(8, suggested / 3)) : 8
        setArtPose('listening')
        foley('pour')
        const start = performance.now()
        let lastPour = start
        function stream(now: number) {
          if (now - lastPour >= 300) { foley('pour'); lastPour = now }
          amounts[index] = Math.min(
            ceiling,
            original + 1 + Math.floor(Math.max(0, now - start) * rate / 1000),
          )
          render(now)
          if (amounts[index] < ceiling) frame = requestAnimationFrame(stream)
          else stop()
        }
        frame = requestAnimationFrame(stream)
      }, 360),
    }
    render()
  }

  function refreshTitle() {
    if (plan.mode === 'advanced') byId('mixSpeech').textContent = cupName() ?? plan.candidate.recipe.name
  }

  function open(entry: Entry, nextPlan: BenchPlan) {
    stop(true)
    const next = JSON.stringify([
      entry.story, entry.key, entry.alcohol, entry.chord, entry.adaptive, nextPlan,
    ])
    setArtPose('polishing')
    plan = nextPlan
    if (next !== signature) {
      previousAmounts = null
      signature = next
      lines = plan.mode === 'advanced'
        ? plan.candidate.lines.map(line => ({ ...line, ml: 0 })) : []
      const items: MixingSession['items'] = plan.mode === 'advanced'
        ? plan.candidate.lines.map(line => [ingredientName(line.ingredientId), line.ml])
        : buildDrinkSpec(entry, 'recommended').ingredients.map(p => [p.name, p.amount])
      session = { entry, items, amounts: items.map(() => 0) }
      byId('bottleOptions').open = false
    }
    byId('mixTitle').textContent =
      'Isack 的酒方 · ' + (entry.alcohol ? '鸡尾酒' : '无酒精')
    const advanced = plan.mode === 'advanced'
    byId('flavorMeter').hidden = !advanced
    byId('standard').textContent = advanced ? '取推荐酒方' : '取标准酒方'
    byId('adjustMix').hidden = byId('practice').hidden = byId('mixCheck').hidden = true
    if (plan.mode === 'advanced') {
      refreshTitle()
    } else {
      const drink = menu[entry.key]
      byId('mixSpeech').textContent = drink.name + '　/　' + drink.feeling
      byId('mixReason').textContent = [
        chordInfo(entry)?.summary, recipeData(entry).how || drink.reason,
      ].filter(Boolean).join('　')
    }
    renderSwaps()
    renderBottles()
    render()
    byId('mixSpeech').focus({ preventScroll: true })
  }

  function renderSwaps() {
    const container = byId('bottleSwaps')
    swapFields.length = 0
    container.replaceChildren()
    if (plan.mode === 'advanced') {
      const recommendation = plan.candidate
      const changes = lines.flatMap((line, i) => {
        const previous = recommendation.lines[i].ingredientId
        return previous === line.ingredientId ? [] : [ingredientName(previous) + '换成' + ingredientName(line.ingredientId)]
      })
      byId('mixReason').textContent = changes.length
        ? changes.join('、') + '。看看杯中青格，边倒边留意风味。'
        : recommendation.explanation[0] || ''
      const notes = node('p', '只有还没倒入杯中的原料可以替换。')
      container.append(notes)
      for (const [index, line] of lines.entries()) {
        const options = availableSubstitutes(plan.candidate, lines, line.slotId, plan.constraints)
          .filter(item => item.id !== line.ingredientId)
        if (!options.length) continue
        const label = node('label', ingredientName(line.ingredientId))
        const select = node('select', '')
        select.dataset.index = String(index)
        select.setAttribute('aria-label', '替换' + ingredientName(line.ingredientId))
        const current = node('option', '保留这瓶')
        current.value = line.ingredientId
        select.append(current)
        for (const item of options) {
          const option = node('option', item.nameZh)
          option.value = item.id
          select.append(option)
        }
        select.onchange = () => {
          if (session.amounts[index] || gesture || tap) return
          previousAmounts = null
          line.ingredientId = select.value
          session.items[index][0] = ingredientName(select.value)
          renderBottles()
          renderSwaps()
          render()
          byId('bottleSwaps').querySelector<HTMLSelectElement>('select[data-index="' + index + '"]')?.focus()
        }
        swapFields.push(select)
        label.append(select)
        container.append(label)
      }
    }
    byId('bottleOptions').hidden = swapFields.length === 0
  }

  function renderBottles() {
    const { items } = session
    amountRows.length = 0
    byId('amounts').replaceChildren(...items.map(([name], i) => {
      const row = node('div', '', 'pourRow')
      const label = node('span', name + ' ')
      const value = node('em', '')
      const excess = node('small', '', 'pourExcess')
      label.append(value, excess)
      const drain = node('button', '')
      const add = node('button', '补 1 mL')
      add.setAttribute('aria-label', '补入' + name + ' 1 毫升')
      drain.onclick = () => {
        previousAmounts = [...session.amounts]
        session.amounts[i] = Math.max(0, session.amounts[i] - drainStep(i))
        render()
      }
      add.onclick = () => {
        previousAmounts = [...session.amounts]
        session.amounts[i] = Math.min(limit(i), session.amounts[i] + 1)
        render()
      }
      row.append(label, drain, add)
      amountRows.push({ value, excess, drain, add })
      return row
    }))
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
  }

  byId('undoPour').onclick = () => {
    if (!previousAmounts || tap || gesture) return
    session.amounts = previousAmounts
    previousAmounts = null
    render()
    flash('已恢复上一步的杯中用量。')
  }
  byId('resetMix').onclick = () => {
    stop()
    foley('ice')
    if (session.amounts.some(ml => ml > 0)) previousAmounts = [...session.amounts]
    session.amounts.fill(0)
    render()
    flash('换了一杯新冰。')
  }
  function serve() {
    if (plan.mode === 'advanced') {
      const result = assess(plan.candidate, lines, plan.constraints, 'receipt')
      if (!result.valid) { render(); return }
      setArtPose('serving')
      const seal = session.entry.adaptive ? buildAdaptiveSpec : buildAdvancedSpec
      finish(seal(session.entry, plan.preferences, plan.constraints, plan.candidate, lines, result), session.entry.story)
      return
    }
    const finalDrink = buildDrinkSpec(
      { ...session.entry, amounts: session.amounts },
      'final',
    )
    setArtPose('serving')
    finish(finalDrink, session.entry.story)
  }
  byId('take').onclick = () => {
    if (!byId('take').disabled) serve()
  }
  byId('practice').onclick = () => {
    if (!assessment || assessment.valid || plan.mode !== 'advanced') return
    byId('practiceResult').textContent = lines.filter(line => line.ml).map(line =>
      ingredientName(line.ingredientId) + ' ' + line.ml + ' mL').join('、')
    byId('practiceReason').textContent = '练习已完成。本杯配比未通过校验。' + assessment.issues.join(' ')
    byId('practiceSlip').showModal()
  }
  byId('closePractice').onclick = () => byId('practiceSlip').close()
  function measureRecommendation() {
    stop()
    previousAmounts = null
    if (plan.mode === 'advanced') {
      lines = plan.candidate.lines.map(line => ({ ...line }))
      session.items = lines.map(line => [ingredientName(line.ingredientId), line.ml])
      renderBottles()
      renderSwaps()
    }
    session.amounts = session.items.map(item => item[1])
    render()
  }
  byId('adjustMix').onclick = () => {
    stop()
    previousAmounts = [...session.amounts]
    session.amounts = session.items.map(item => item[1])
    render()
  }
  byId('standard').onclick = () => {
    measureRecommendation()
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
    refreshTitle,
    stop,
    resume: () => open(session.entry, plan),
    reset: () => {
      stop()
      previousAmounts = null
      signature = ''
      plan = { mode: 'legacy' }
      lines = []
      assessment = null
      amountRows.length = 0
      session = {
        entry: { story: '', key: 'spark', alcohol: false },
        items: [],
        amounts: [],
      }
    },
    redraw: render,
  }
}
