import backURL from '../assets/scene/club.png'
import spriteURL from '../assets/scene/isack-shift.png'
import heritageURL from '../assets/scene/heritage.png'
import rainyURL from '../assets/scene/rainy.png'
import midnightURL from '../assets/scene/midnight.png'
const plates = { heritage: heritageURL, rainy: rainyURL, midnight: midnightURL }
export type Direction = keyof typeof plates
// A single native-pixel stage. All mutable state belongs to this canvas instance.
const rooms = {
  heritage: {
    window: [318, 38, 163, 91],
    sign: [105, 34, 1],
    actor: [371, 1.35],
    height: 230,
    top: 0,
    center: 320,
    phone: 311,
    drops: 20,
    rain: '#89929a',
  },
  rainy: {
    window: [95, 20, 364, 112],
    sign: [105, 39, 0.56],
    actor: [354, 1.45],
    height: 207,
    top: 10,
    center: 308,
    phone: 306,
    drops: 65,
    rain: '#b1c7be',
  },
  midnight: {
    window: [228, 30, 122, 90],
    sign: [241, 57, 0.5],
    actor: [352, 1.8],
    height: 145,
    top: 59,
    center: 397,
    phone: 380,
    drops: 10,
    rain: '#9b9297',
  },
}
const poses = [
  'idle',
  'blink',
  'listening',
  'speaking',
  'thinking',
  'polishing',
  'serving',
] as const
export type Pose = typeof poses[number]
const beatLength = {
  idle: 520,
  blink: 110,
  listening: 450,
  speaking: 160,
  thinking: 580,
  polishing: 200,
  serving: 300,
}
// Literal URLs also let the offline build embed the same five bitmaps.

async function loadImage(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

function surface(w: number, h: number) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el
}

// Bake the hand-lettering only after the local typeface resolves.
function makeNeon() {
  const el = surface(217, 74)
  const c = el.getContext('2d')!
  c.translate(2, 11)
  c.rotate(-0.05)
  c.textBaseline = 'top'
  const tubes = (x: number, y: number) => {
    c.font = '35px Yellowtail'
    c.fillText('The Red Strings', x, y)
    c.font = '30px Yellowtail'
    c.fillText('Club', x + 124, y + 31)
  }
  c.fillStyle = '#381c2d'
  tubes(2, 3)
  c.shadowColor = '#c53356'
  c.shadowBlur = 3
  c.fillStyle = '#cf3b58'
  tubes(0, 1)
  c.shadowBlur = 0
  c.fillStyle = '#ff879c'
  tubes(0, 0)
  return el
}

function rainAndTrain(c: CanvasRenderingContext2D, room: typeof rooms[Direction], id: Direction, t: number) {
  const [x, y, w, h] = room.window
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  // Glazing is divided by real mullions; preserve those pieces during the rain pass.
  const panes = w > 200 ? 4 : 3
  c.beginPath()
  for (let i = 0; i < panes; i++) {
    const start = x + Math.floor((w * i) / panes) + (i ? 3 : 0)
    const end = x + Math.floor((w * (i + 1)) / panes) - (i < panes - 1 ? 1 : 0)
    c.rect(start, y, end - start, Math.floor(h / 4))
    c.rect(
      start,
      y + Math.floor(h / 4) + 2,
      end - start,
      h - Math.floor(h / 4) - 2,
    )
  }
  c.clip()
  if (id === 'rainy') {
    const tx = (Math.floor(t / 125) % (w + 115)) - 82
    const ty = y + Math.floor(h * 0.81) - 5 - Math.floor((tx / w) * 5)
    c.fillStyle = '#354852'
    c.fillRect(x + tx, ty, 44, 5)
    c.fillStyle = '#a48c79'
    for (let i = 0; i < 7; i++) c.fillRect(x + tx + 3 + i * 6, ty + 1, 3, 1)
    c.fillStyle = '#e7b286'
    c.fillRect(x + tx + 42, ty + 2, 2, 1)
  }
  c.fillStyle = room.rain
  for (let i = 0; i < room.drops; i++) {
    const long = i % 4 === 0
    const n = Math.floor(t / (long ? 60 : 87)) + i * 31
    const sy = (n % (h + 7)) - 4
    const sx =
      (i * 79 + Math.floor(n / (h + 7)) * 41 + w - Math.floor(sy / 6)) % w
    c.globalAlpha = long ? 0.54 : 0.27
    c.fillRect(x + sx, y + sy, 1, long ? 4 : 2)
    if (long) c.fillRect(x + sx - 1, y + sy + 4, 1, 2)
  }
  c.restore()
}

function drawLip(c: CanvasRenderingContext2D, x: number) {
  // Only the lower apron is occluded, keeping the hand and glass in front of the rail.
  c.fillStyle = '#342131'
  c.fillRect(x, 159, 86, 2)
  c.fillStyle = '#ba8078'
  c.fillRect(x + 3, 159, 46, 1)
}

export async function createStage(canvas: HTMLCanvasElement, initial: Direction) {
  const [back, sprites, initialPlate] = await Promise.all([
    loadImage(backURL), loadImage(spriteURL), loadImage(plates[initial]),
    document.fonts.load('35px Yellowtail', 'The Red Strings Club'),
  ])
  let plate = initialPlate
  const loaded = new Map<Direction, HTMLImageElement>([[initial, plate]])
  let revision = 0
  let paused = false
  const neon = makeNeon()
  const base = surface(640, 230)
  const baseCtx = base.getContext('2d')!
  const world = surface(640, 230)
  const art = world.getContext('2d')!
  const display = canvas.getContext('2d')!
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const still = () => paused || motion.matches
  let direction: Direction = initial,
    pose: Pose = 'idle',
    age = 0,
    poseAt = 0,
    timer: number | undefined
  let inView = true,
    disposed = false,
    ratio = 2.7
  // Native render tick (12 fps) suits the rain; pose and lighting use slower clocks.
  function bake() {
    baseCtx.drawImage(back, 0, 0)
    baseCtx.drawImage(plate, 0, 0)
  }
  function render() {
    const room = rooms[direction]
    art.drawImage(base, 0, 0)
    art.imageSmoothingEnabled = false
    rainAndTrain(art, room, direction, still() ? 0 : age)
    const [sx, sy, scale] = room.sign
    const height = Math.min(room.height, Math.floor(640 / ratio))
    const width = Math.min(640, Math.max(1, Math.round(height * ratio)))
    const center = ratio < 2.05 ? room.phone : room.center
    const cx = Math.max(
      0,
      Math.min(640 - width, Math.round(center - width / 2)),
    )
    const cy = Math.min(
      230 - height,
      room.top + Math.floor((room.height - height) / 2),
    )
    const signX =
      direction === 'midnight' && ratio < 2.05 ? cx + 3 : Math.max(sx, cx + 7)
    const signY = direction === 'midnight' ? Math.max(sy, cy + 6) : sy
    art.globalAlpha = direction === 'midnight' ? 0.67 : 0.99
    if (!still() && age % 14700 > 14533) art.globalAlpha *= 0.78
    art.drawImage(
      neon,
      signX,
      signY,
      Math.round(217 * scale),
      Math.round(74 * scale),
    )
    art.globalAlpha = 1
    const elapsed = age - poseAt
    let row = poses.indexOf(pose)
    let beat = still() ? 2 : Math.floor(elapsed / beatLength[pose]) % 4
    if (pose === 'serving' && !still())
      beat = Math.min(3, Math.floor(elapsed / beatLength.serving))
    if (pose === 'blink' && !still()) {
      const phase = elapsed % 3200
      beat = phase < 240 || phase > 3060 ? 1 : 0
    }
    if (
      pose === 'idle' &&
      !still() &&
      ((age % 12830 > 3710 && age % 12830 < 3890) || age % 12830 > 12670)
    ) {
      row = 1
      beat = 1
    }
    const [ax, zoom] = room.actor
    const foot = 159,
      faceY = foot - Math.round(46 * zoom)
    art.drawImage(
      sprites,
      beat * 56,
      row * 52,
      56,
      46,
      ax,
      faceY,
      Math.round(56 * zoom),
      Math.round(46 * zoom),
    )
    drawLip(art, ax + 4)
    // A single reserved highlight set connects the shelf glass and bar varnish.
    const glow = still() ? 2 : Math.floor(age / 440) % 17
    if (glow < 5) {
      art.fillStyle = '#c2b2a3'
      art.fillRect(522, 78 + glow, 1, 3)
      art.fillRect(572, 80 + glow, 1, 2)
      art.fillStyle = '#ad7b79'
      art.fillRect(471 + glow, 161, 6, 1)
    }
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    display.imageSmoothingEnabled = false
    display.drawImage(world, cx, cy, width, height, 0, 0, width, height)
  }
  function schedule() {
    clearInterval(timer)
    if (disposed || document.hidden || !inView || canvas.hidden) return
    render()
    if (motion.matches || paused) return
    let previous = performance.now()
    timer = window.setInterval(() => {
      const now = performance.now()
      age += Math.min(now - previous, 160)
      previous = now
      render()
    }, 1000 / 12)
  }
  function resize() {
    const box = canvas.getBoundingClientRect()
    if (box.width && box.height)
      ratio = Math.max(0.8, Math.min(5, box.width / box.height))
    render()
  }
  const sizeObserver = new ResizeObserver(resize)
  sizeObserver.observe(canvas)
  const intersection = new IntersectionObserver((entries) => {
    inView = entries.some(entry => entry.isIntersecting)
    schedule()
  })
  intersection.observe(canvas)
  motion.addEventListener('change', schedule)
  document.addEventListener('visibilitychange', schedule)
  bake()
  resize()
  schedule()
  return {
    async setDirection(id: Direction) {
      const ticket = ++revision
      const image = loaded.get(id) ?? await loadImage(plates[id])
      if (disposed || ticket !== revision) return
      loaded.set(id, image)
      plate = image
      direction = id
      bake()
      render()
    },
    setPaused(value: boolean) { paused = value; schedule() },
    setPose(id: Pose) {
      if (!poses.includes(id)) throw new RangeError('Unknown Isack pose: ' + id)
      if (id === pose) return
      pose = id
      poseAt = age
      render()
    },
    destroy() {
      revision++
      disposed = true
      clearInterval(timer)
      sizeObserver.disconnect()
      intersection.disconnect()
      motion.removeEventListener('change', schedule)
      document.removeEventListener('visibilitychange', schedule)
    },
  }
}
