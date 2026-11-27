import { byId } from './dom'

// Conversation shares the club frame. The preview shares the instrument frame.
const acts = {
  club: 'I · The Club',
  tune: 'II · Tuning',
  mix: 'III · Mixology',
  result: 'IV · Your Recipe',
  shelf: 'Recipe Book',
} as const
export type Scene = keyof typeof acts

export function createScenes(onLeave: (previous: Scene) => void) {
  let active: Scene = 'club'
  return {
    get active() {
      return active
    },
    enter(next: Scene) {
      if (next !== active) onLeave(active)
      for (const scene of Object.keys(acts) as Scene[])
        byId(scene).hidden = scene !== next
      byId('act').textContent = acts[next]
      if (active === next) return
      active = next
      const el = byId(next)
      el.classList.remove('sceneIn')
      void el.offsetWidth
      el.classList.add('sceneIn')
      window.scrollTo(0, 0)
    },
  }
}
