import { byId } from './dom'
import '../styles/house.css'

type Routes = Record<'club'|'strings'|'mix'|'archive'|'pantry', () => void> & { canMix: () => boolean }
export function initHouse(routes: Routes) {
  const map = document.querySelector<HTMLDialogElement>('#houseMap')!
  const settings = document.querySelector<HTMLDialogElement>('#houseSettings')!
  document.querySelector<HTMLButtonElement>('#houseNav')!.onclick = () => {
    const safety = byId('talk').dataset.state === 'safety'
    for (const button of map.querySelectorAll<HTMLButtonElement>('button[data-room]')) {
      const route = button.dataset.room
      button.disabled = (route === 'mix' && !routes.canMix()) || (safety && route !== 'club' && route !== 'settings')
    }
    document.getElementById('roomHint')!.textContent = routes.canMix() || safety ? '' : '确认六弦与酒方后，调酒台开放。'
    map.showModal()
  }
  map.querySelector<HTMLButtonElement>('#closeMap')!.onclick = () => map.close()
  settings.querySelector<HTMLButtonElement>('#closeSettings')!.onclick = () => settings.close()
  settings.querySelector<HTMLButtonElement>('#settingsPantry')!.onclick = () => {
    settings.close()
    routes.pantry()
  }
  for (const button of map.querySelectorAll<HTMLButtonElement>('button[data-room]')) {
    button.onclick = () => {
      map.close()
      const room = button.dataset.room as Exclude<keyof Routes,'canMix'>|'settings'
      if (room === 'settings') settings.showModal()
      else routes[room]()
    }
  }
}
