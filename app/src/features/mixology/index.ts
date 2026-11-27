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
import { buildAdvancedSpec, type AnyDrinkSpec } from '../../domain/mixology/spec'
import type { Assessment, MixLine } from '../../domain/mixology/types'
import { ingredientName, type BenchPlan } from './plan'
import { createFlavorMeter } from './meter'

interface Pour {
  index: number
  pointerId: number
  timer: number
  held: boolean
}

export function createBench(finish: (spec: AnyDrinkSpec, story: string) => void) {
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
  const drawMeter = createFlavorMeter()
  const swapFields: HTMLSelectElement[] = []

  function updateAssessment() {
    if (plan.mode !== 'advanced') return
    for (const [index, line] of lines.entries()) line.ml = session.amounts[index]
    assessment = assess(plan.candidate, lines, plan.constraints)
    drawMeter(plan.candidate.target, assessment.estimated, assessment.totalMl)
    const partial = lines.some(line => !line.ml)
    const active = !!tap || !!gesture
    let help = ''
    if (assessment.totalMl && !active) {
      if (!assessment.valid && !partial) help = assessment.issues[0] ?? ''
      else if (assessment.valid) help = '配比已通过校验，可以写酒方了。'
    }
    byId('mixCheck').hidden = !help
    if (byId('mixCheck').textContent !== help) byId('mixCheck').textContent = help
    byId('practice').hidden = assessment.valid || active || assessment.totalMl === 0
    byId('adjustMix').hidden = assessment.valid || active || partial
    for (const field of swapFields) {
      const index = Number(field.dataset.index)
      field.disabled = active || session.amounts[index] > 0
      field.title = field.disabled ? '这瓶已经倒入，换杯新冰后可以换瓶。' : ''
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
    byId('amounts').replaceChildren(
      ...items.map(([name, ml], i) => {
        const line = node('span', name + ' ')
        line.append(node('em', amounts[i] + ' / ' + ml + ' mL'))
        return line
      }),
    )
    const ready = view ? view.withinRecipeLimits : amounts.length > 0 && amounts.every(ml => ml >= 1)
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
    setArtPose('listening')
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
        if (!gesture || amounts[index] >= limit(index)) return
        gesture.held = true
        setArtPose('listening')
        foley('pour')
        const start = performance.now(),
          original = amounts[index]
        let lastPour = start
        function stream(now: number) {
          if (now - lastPour >= 300) { foley('pour'); lastPour = now }
          amounts[index] = Math.min(
            limit(index),
            Math.max(
              original + 1,
              Math.round(original + ((now - start) * items[index][1]) / 1350),
            ),
          )
          render(now)
          if (amounts[index] < limit(index)) frame = requestAnimationFrame(stream)
          else stop()
        }
        frame = requestAnimationFrame(stream)
      }, 255),
    }
    render()
  }

  function open(entry: Entry, nextPlan: BenchPlan) {
    stop(true)
    const next = JSON.stringify([
      entry.story, entry.key, entry.alcohol, entry.chord, nextPlan,
    ])
    setArtPose('polishing')
    plan = nextPlan
    if (next !== signature) {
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
      byId('mixSpeech').textContent = plan.candidate.recipe.name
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

  byId('resetMix').onclick = () => {
    stop()
    foley('ice')
    session.amounts.fill(0)
    render()
    flash('换了一杯新冰。')
  }
  function serve() {
    if (plan.mode === 'advanced') {
      const result = assess(plan.candidate, lines, plan.constraints)
      if (!result.valid) { render(); return }
      setArtPose('serving')
      finish(buildAdvancedSpec(session.entry, plan.preferences, plan.constraints, plan.candidate, lines, result), session.entry.story)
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
    stop,
    resume: () => open(session.entry, plan),
    reset: () => {
      stop()
      signature = ''
      plan = { mode: 'legacy' }
      lines = []
      assessment = null
      session = {
        entry: { story: '', key: 'spark', alcohol: false },
        items: [],
        amounts: [],
      }
    },
    redraw: render,
  }
}
