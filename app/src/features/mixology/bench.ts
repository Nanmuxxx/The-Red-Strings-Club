import { bottle } from '../../art/bottle'
import type { ArtFrame } from '../../integration/art-frame'
import { byId, reduced } from '../../app/dom'
import { painter, tintFor, drawBottle, mixedColor, tumbler } from '../../art'
export function mixLayout(count: number) {
  const mobile = matchMedia('(max-width:700px)').matches,
    w = mobile ? 390 : 640,
    h = mobile ? 235 : 245,
    n = count
  return {
    w,
    h,
    centers:
      n === 2
        ? [w * 0.25, w * 0.75]
        : Array.from({ length: n }, (_, i) => (w * (i + 0.5)) / n),
    base: mobile ? 125 : 130,
    glassX: w / 2,
    glassBase: h - 11,
  }
}
export function drawBench(
  items: [string, number][],
  amounts: number[],
  active: number,
  time = 0,
  frame?: ArtFrame,
) {
  if (byId('mix').hidden) return
  const qty = frame?.pours.map(p => p.actualMl) ?? amounts
  const ingredientIds = frame?.pours.map(p => p.actualIngredientId)
  const cv = byId('mixCanvas'),
    { w, h, centers, base, glassX, glassBase } = mixLayout(items.length)
  if (cv.width !== w || cv.height !== h) {
    cv.width = w
    cv.height = h
  }
  const c = cv.getContext('2d')!,
    { r, ln, poly } = painter(c)
  r(0, 0, w, h, '#271320')
  // Dark damask repeats on the back wall, a picture rail and hand-scored walnut worktop.
  for (let j = 0; j < 8; j++) {
    for (let i = -1; i < w / 20 + 1; i++) {
      const x = i * 21 + (j % 2) * 10,
        y = j * 17 + 3
      ln(x, y + 3, x + 3, y, '#382032')
      ln(x + 3, y, x + 6, y + 3, '#382032')
      ln(x + 3, y + 1, x + 3, y + 8, '#402132')
      r(x + 2, y + 6, 3, 1, '#452639')
    }
  }
  r(0, base - 11, w, 13, '#371e2c')
  r(0, base - 10, w, 1, '#76505a')
  r(0, base - 6, w, 2, '#4d2d3a')
  r(0, base - 1, w, 6, '#724152')
  r(0, base + 5, w, 3, '#2e1b2b')
  r(0, base + 8, w, h - base - 8, '#512b3c')
  for (let y = base + 15; y < h; y += 21) {
    r(0, y, w, 1, '#321b2a')
    r(0, y + 1, w, 1, '#754251')
  }
  for (let i = 0; i < 84; i++) {
    let x = (i * 71 + 19) % w,
      y = base + 12 + ((i * 37) % (h - base - 13))
    r(x, y, 3 + ((i * 11) % 25), 1, i % 3 ? '#5c3444' : '#653a4b')
  }
  // Bar mat, bowl of ice and a spoon set the foreground plane.
  poly(
    [
      [glassX - 54, glassBase - 8],
      [glassX + 57, glassBase - 8],
      [glassX + 70, glassBase + 3],
      [glassX - 62, glassBase + 3],
    ],
    '#302230',
  )
  for (let y = glassBase - 5; y < glassBase + 2; y += 3)
    r(glassX - 53, y, 107, 1, '#453241')
  const bowl = w * 0.83,
    by = h - 31
  poly(
    [
      [bowl - 20, by],
      [bowl + 24, by],
      [bowl + 16, by + 12],
      [bowl - 12, by + 12],
    ],
    '#726573',
  )
  r(bowl - 21, by, 45, 2, '#b9a8aa')
  for (let i = 0; i < 4; i++) {
    const x = bowl - 14 + i * 8,
      y = by - 4 - (i % 2) * 5
    poly(
      [
        [x, y],
        [x + 6, y - 2],
        [x + 10, y + 3],
        [x + 5, y + 8],
        [x - 2, y + 6],
      ],
      '#93a4ad',
    )
    ln(x, y, x + 6, y - 2, '#d6d0cc')
  }
  const spoonX = Math.round(w * 0.12)
  ln(spoonX, h - 24, spoonX + 31, h - 38, '#8c7884', 2)
  r(spoonX + 30, h - 41, 8, 5, '#b09ba2')
  const names = items.map((r) => r[0])
  const classic = !frame || document.documentElement.dataset.environment === 'classic'
  const sprites = classic ? [] : names.map((name, i) => bottle(tintFor(name, ingredientIds?.[i]), i))
  centers.forEach((pos, i) => {
    const x = Math.round(pos)
    c.save()
    if (active === i) c.globalAlpha = 0.4
    const sprite = sprites[i]
    if (sprite) c.drawImage(sprite, x - 22, base - sprite.height)
    else drawBottle(c, x, base - 3, i, tintFor(names[i], ingredientIds?.[i]))
    c.restore()
    const str = names[i]
    c.font = '12px Fusion'
    c.textAlign = 'center'
    const width = Math.min(w / items.length - 4, Math.max(50, Math.ceil(c.measureText(str).width) + 12))
    r(x - width / 2, base + 10, width, 18, '#29202c')
    r(x - width / 2, base + 10, width, 1, '#986071')
    c.fillStyle = '#e4d1d2'
    c.fillText(str, x, base + 23, width - 6)
  })
  const still = reduced() || document.documentElement.classList.contains('stillArt')
  const vol = frame?.totalMl ?? qty.reduce((a, b) => a + b, 0)
  const mixColor = mixedColor(names, qty, ingredientIds),
    ratio = vol / 255
  cv.dataset.totalMl = String(vol)
  cv.dataset.liquid = mixColor
  cv.dataset.pouring = String(active >= 0)
  const surfaceY = tumbler(
    c,
    glassX,
    glassBase,
    ratio,
    mixColor,
    48,
    62,
    active >= 0 && !still ? Math.round(Math.sin(time / 75) * 2) : 0,
  )
  if (active >= 0) {
    const tipX = Math.round(glassX - 10),
      tipY = glassBase - 73
    // Horizontal bottle lifted from the rack, neck pointing down toward the glass.
    c.save()
    c.translate(tipX, tipY)
    const portion = qty[active] / Math.max(1, items[active][1])
    c.rotate(still ? 2.15 : 2.03 + 0.17 * Math.min(1, portion))
    const HH = [74, 67, 84][active % 3]
    const sprite = sprites[active]
    if (sprite) c.drawImage(sprite, 0, 6, 44, sprite.height - 6, -22, 0, 44, sprite.height - 6)
    else drawBottle(c, 0, HH, active, tintFor(names[active], ingredientIds?.[active]))
    c.restore()
    ln(
      tipX - 1,
      tipY + 2,
      glassX - 7,
      surfaceY,
      tintFor(names[active], ingredientIds?.[active]),
      2,
    )
    if (!still)
      r(tipX + 3, tipY + 8 + (Math.floor(time / 65) % 13), 1, 3, '#e8d3c8')
  }
}
