import { byId, node } from '../../app/dom'
import { axes, type Axis, type FlavorVector } from '../../domain/mixology/types'

const names: Record<Axis, string> = {
  acidity: '酸', sweetness: '甜', bitterness: '苦', spice: '辛香', freshness: '清爽', body: '醇厚',
}
export function createFlavorMeter() {
  const tracks = axes.map(axis => {
    const item = node('div', '', 'flavorChannel')
    const label = node('span', names[axis])
    const rail = node('span', '', 'meterRail')
    const actual = node('span', '', 'meterFill')
    const target = node('span', '', 'meterMark')
    rail.append(actual, target)
    item.append(label, rail)
    byId('flavorTracks').append(item)
    return { axis, rail, actual, target }
  })
  return (target: FlavorVector, estimated: FlavorVector, totalMl: number) => {
    byId('mixVolume').value = totalMl + ' mL'
    for (const track of tracks) {
      const want = Math.round(target[track.axis] * 100)
      const got = Math.round(estimated[track.axis] * 100)
      track.target.style.left = want + '%'
      track.actual.style.width = got + '%'
      track.rail.setAttribute('role', 'img')
      const readout = names[track.axis] + ' · 目标 ' + want + '，杯中估计 ' + got + '（满格 100）'
      track.rail.setAttribute('aria-label', readout)
      track.rail.title = readout
    }
  }
}
