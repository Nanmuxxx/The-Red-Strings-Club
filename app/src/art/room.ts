import { actorFrames, artSettings } from '../assets/registry'
import { initStage } from './stage-runtime'
import { painter } from './painter'

function getContext(id: string) {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLCanvasElement))
    throw new Error('Missing scene canvas: ' + id)
  const context = element.getContext('2d')
  if (!context) throw new Error('Canvas 2D unavailable: ' + id)
  return context
}

function decorateRoom() {
  const back = getContext('setBack'),
    front = getContext('setFront')
  const { r, ln, poly } = painter(back)
  // Small colored silhouettes carry the scale of the room into the mixing close-up.
  function smallBottle(x: number, y: number, h: number, c: string) {
    r(x + 2, y, 2, 4, '#988080')
    r(x + 1, y + 3, 4, 3, c)
    r(x, y + 6, 6, h - 6, c)
    r(x + 1, y + 7, 1, h - 8, '#927379')
    r(x, y + h - 5, 6, 2, '#b39687')
  }
  const shelfBottles: [number, number, number, string][] = [
    [521, 76, 17, '#436169'],
    [533, 78, 15, '#743747'],
    [542, 73, 20, '#695044'],
    [571, 75, 18, '#395661'],
    [584, 79, 14, '#753a50'],
  ]
  shelfBottles.forEach((v) => smallBottle(...v))
  // Framed listening poster beside the booth.
  r(94, 75, 29, 45, '#160f1d')
  r(96, 76, 25, 42, '#78515b')
  r(98, 78, 21, 37, '#281c2b')
  r(100, 81, 17, 28, '#403544')
  poly(
    [
      [101, 100],
      [109, 84],
      [116, 104],
      [116, 106],
      [100, 106],
    ],
    '#675161',
  )
  ln(104, 102, 112, 90, '#a17379')
  r(103, 111, 12, 1, '#a17379')
  // Art deco wall sconces, their bands have defined pixel boundaries.
  for (const x of [137, 463]) {
    r(x, 67, 3, 16, '#171323')
    r(x - 3, 68, 9, 12, '#4c3749')
    r(x - 4, 67, 11, 2, '#6f4a58')
    r(x - 2, 70, 7, 8, '#764252')
    r(x, 70, 3, 7, '#b46b79')
    r(x + 1, 70, 1, 6, '#df9a9f')
    r(x - 3, 79, 9, 2, '#382c40')
  }
  // Cold desk lamp and a folded bar towel.
  r(478, 148, 21, 2, '#271824')
  r(486, 133, 3, 16, '#786076')
  r(482, 147, 12, 2, '#897385')
  poly(
    [
      [478, 124],
      [492, 124],
      [501, 133],
      [471, 133],
    ],
    '#28424d',
  )
  r(472, 133, 29, 2, '#51808a')
  r(478, 135, 15, 1, '#96a7a2')
  r(486, 121, 2, 3, '#786071')
  const f = painter(front)
  f.r(381, 159, 76, 1, '#976372')
  f.r(380, 160, 84, 2, '#5d3549')
  f.r(430, 157, 13, 2, '#b89091')
  f.r(433, 155, 9, 2, '#735661')
  f.r(431, 154, 11, 1, '#c8b1a4')
  // Two foreground stools anchor the lower plane. They are independent of the scenic backdrop.
  for (const x of [352, 551]) {
    f.r(x + 1, 204, 19, 2, '#1a121e')
    f.r(x + 4, 207, 3, 15, '#302033')
    f.r(x + 16, 207, 3, 15, '#302033')
    f.r(x + 4, 216, 15, 2, '#503044')
    f.r(x, 201, 24, 3, '#3a2134')
    f.r(x - 1, 199, 26, 3, '#653246')
    f.r(x + 2, 198, 20, 1, '#945466')
  }
  const c = getContext('sign'),
    sg = c.canvas,
    gl = painter(c)
  c.clearRect(0, 0, 242, 85)
  // The live lettering and its dim backing tubes sit on independent wall fittings.
  gl.ln(19, 33, 184, 24, '#38202d')
  gl.ln(11, 46, 175, 37, '#35202c')
  gl.ln(177, 37, 197, 42, '#372330')
  gl.ln(197, 42, 197, 65, '#402832')
  gl.r(193, 65, 8, 4, '#432a37')
  c.save()
  c.translate(4, 11)
  c.rotate(-0.055)
  c.textBaseline = 'top'
  function lettering(dx: number, dy: number) {
    c.font = '36px Yellowtail'
    c.fillText('The Red Strings', 3 + dx, 2 + dy)
    c.font = '31px Yellowtail'
    c.fillText('Club', 125 + dx, 35 + dy)
  }
  c.fillStyle = '#47162a'
  lettering(2, 3)
  c.shadowColor = '#c5274c'
  c.shadowBlur = 3
  c.fillStyle = '#d83155'
  lettering(0, 1)
  c.shadowBlur = 0
  c.fillStyle = '#ff708b'
  lettering(0, 0)
  c.restore()
  const pix = c.getImageData(0, 0, sg.width, sg.height),
    data = pix.data
  for (let y = 1; y < sg.height - 1; y++) {
    for (let x = 1; x < sg.width - 1; x++) {
      const k = (y * sg.width + x) * 4,
        up = k - sg.width * 4
      if (data[k] > 225 && data[k + 1] > 80 && data[up + 1] < 75) {
        data[k] = 255
        data[k + 1] = 168
        data[k + 2] = 178
      }
      data[k + 3] = Math.round(data[k + 3] / 30) * 30
    }
  }
  c.putImageData(pix, 0, 0)
}

export async function initArt(): Promise<void> {
  await Promise.allSettled([
    document.fonts.load('24px Fusion', '坐吧'),
    document.fonts.load('20px VT', '123'),
    document.fonts.load('38px ' + artSettings.letteringFace, 'Club'),
  ])
  decorateRoom()
  const actor = document.querySelector<HTMLImageElement>('#actor')
  const sign = document.querySelector<HTMLCanvasElement>('#sign')
  const club = document.querySelector<HTMLElement>('#club')
  if (!actor || !sign || !club) return
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  await initStage()
  let tick = 0
  let timer: number | undefined
  function paintClassic() {
    tick = (tick + 1) % 32
    const pose = tick === 13 ? 2 : tick >= 23 && tick <= 25 ? 3 : tick % 8 >= 4 ? 1 : 0
    if (actor!.dataset.pose !== String(pose)) {
      actor!.src = actorFrames[pose]
      actor!.dataset.pose = String(pose)
    }
    sign!.classList.toggle('flick', tick === 22)
  }
  function schedule() {
    clearInterval(timer)
    if (document.hidden || club!.hidden || motion.matches || document.documentElement.dataset.environment !== 'classic' || document.documentElement.classList.contains('stillArt')) return
    timer = window.setInterval(paintClassic, artSettings.poseDurationMs)
  }
  const changes = new MutationObserver(schedule)
  changes.observe(club, {attributes: true, attributeFilter: ['hidden']})
  changes.observe(document.documentElement, {attributes: true, attributeFilter: ['data-environment','class']})
  document.addEventListener('visibilitychange', schedule)
  motion.addEventListener('change', schedule)
  schedule()
  if (import.meta.hot) import.meta.hot.dispose(() => {
    clearInterval(timer)
    changes.disconnect()
    document.removeEventListener('visibilitychange', schedule)
    motion.removeEventListener('change', schedule)
  })
}
