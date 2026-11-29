import type { Entry } from '../../domain/model'
import { flavorNotes, type AnyDrinkSpec } from '../../domain/mixology/spec'
import { requestNarrative, type CupDedication } from '../../services/ai/narrative'
import type { BenchPlan } from '../mixology/plan'

type Preview = { entry: Entry; plan: Extract<BenchPlan, { mode: 'advanced' }> }
export type NamingConsent = { dedication?: CupDedication }

export function titleReceipt(drink: AnyDrinkSpec, dedication: CupDedication | undefined): AnyDrinkSpec {
  if (!dedication || drink.schemaVersion === '1.0' || drink.narrative) return drink
  return { ...drink, name: dedication.name,
    narrative: { ...dedication, flavor: flavorNotes(drink.estimatedFlavor) } }
}

/** A dedication follows one accepted story. Slider changes never start more requests. */
export function createCupTitle(paint: (title: CupDedication | undefined, pending: boolean) => void,
                               request = requestNarrative) {
  let active: AbortController | null = null
  let dedication: CupDedication | undefined
  let original: CupDedication | undefined
  function reset() {
    active?.abort()
    active = null
    original = dedication = undefined
    paint(undefined, false)
  }
  function open(consent: NamingConsent | undefined, preview: Preview | null) {
    reset()
    if (!consent) return
    if (consent.dedication) {
      original = dedication = consent.dedication
      paint(dedication, false)
      return
    }
    // Older providers can omit the title. Only the accepted strings and draft amounts
    // are needed to recover it; keep the story, memory and private pantry off this call.
    if (!preview) return
    const {entry, plan} = preview
    const tuning = entry.adaptive ? {strings: entry.adaptive.strings.map(row => ({
      labelZh: row.labelZh, confirmedIntensity: row.confirmedIntensity,
    }))} : {levels: entry.chord, lead: entry.key}
    const controller = new AbortController()
    active = controller
    paint(undefined, true)
    void request({stage: 'preview', summary: '', recipe: plan.candidate.recipe.id,
      lines: plan.candidate.lines, adultConfirmed: plan.constraints.adultConfirmed, ...tuning}, controller.signal)
      .then(({name, inscription, dialogue}) => {
        if (active !== controller) return
        original = dedication = {name, inscription, dialogue}
      })
      .catch(() => { /* Keep the displayed house recipe if naming is unavailable. */ })
      .finally(() => {
        if (active !== controller) return
        active = null
        paint(dedication, false)
      })
  }
  function reject() {
    active?.abort()
    active = null
    dedication = undefined
    paint(undefined, false)
  }
  function restore() {
    dedication = original
    paint(dedication, false)
  }
  return {open, reset, reject, restore, get current() {return dedication}}
}
