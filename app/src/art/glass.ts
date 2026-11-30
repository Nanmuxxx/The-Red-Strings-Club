import { painter } from './painter'
import { menu, recipeData, type Entry } from '../engines'
// House display colors under the bar light. They are independent of sensory estimates.
const liquidTints: Record<string, string> = {
  'green-tea': '#a5a475', 'black-tea': '#9c6344', oolong: '#b28a54', jasmine: '#b7b283',
  'earl-grey': '#996c57', peppermint: '#9caa79', chamomile: '#c5ad70', rooibos: '#aa644b',
  lemon: '#d6c782', lime: '#b6bc79', orange: '#da9a53', grapefruit: '#d89583',
  pineapple: '#d4b06a', cranberry: '#af536e', apple: '#c8a370', grape: '#855575',
  peach: '#d6a28a', pear: '#c1bb8d', mango: '#d7a259', banana: '#d7c192',
  guava: '#ce8c82', lychee: '#d5c4b8', strawberry: '#c16573', raspberry: '#b45f78', blackberry: '#805575',
  'simple-syrup': '#c8bab0', 'ginger-syrup': '#c29e64', 'cinnamon-syrup': '#ad7c58',
  'honey-syrup': '#c89158', 'rose-syrup': '#c68e9c', 'elderflower-syrup': '#ceba8e',
  'lavender-syrup': '#b3a1b3', 'vanilla-syrup': '#c7a977', grenadine: '#ae5468',
  soda: '#a1bac2', tonic: '#abc1be', 'ginger-ale': '#c8a779', 'ginger-beer': '#c49f70',
  cola: '#855f55', 'flower-tonic': '#b2beaa', water: '#a6bac4', 'coconut-water': '#c1c2ae',
  milk: '#ddd3bd', oat: '#cbb697', soy: '#d5c6aa', almond: '#d0bca1',
  espresso: '#745247', 'cold-brew': '#886252', gin: '#b9c2bd', rum: '#c3c0af',
  vodka: '#b4bec4', tequila: '#beb89e',
}
export const tintFor = (name: string, ingredientId?: string) => {
  if (ingredientId && Object.hasOwn(liquidTints, ingredientId)) return liquidTints[ingredientId]
  return /青柠|绿茶|梨汁/.test(name)
    ? '#9fa774'
    : /桃|苹果|威士忌/.test(name)
      ? '#bc8283'
      : /橙|姜|朗姆/.test(name)
        ? '#cba367'
        : /茶/.test(name)
          ? '#ad8764'
          : '#8eb6bf'
}
function labelMotif(
  ctx: CanvasRenderingContext2D,
  index: number,
  x: number,
  y: number,
  col: string,
) {
  const { r, ln } = painter(ctx)
  if (index % 3 === 0) {
    ln(x, y + 3, x + 3, y, col)
    ln(x + 3, y, x + 6, y + 3, col)
    ln(x + 6, y + 3, x + 3, y + 6, col)
    ln(x + 3, y + 6, x, y + 3, col)
    r(x + 3, y + 2, 1, 3, col)
  } else if (index % 3 === 1) {
    r(x + 2, y, 2, 7, col)
    r(x, y + 2, 6, 2, col)
    r(x + 5, y + 3, 2, 2, col)
  } else {
    ln(x, y + 6, x + 5, y, col, 2)
    ln(x + 4, y + 7, x + 8, y + 2, col)
  }
}
export function drawBottle(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  index: number,
  col: string,
) {
  const { r, ln, poly } = painter(ctx)
  const shapes = [
    [
      [-6, -72],
      [5, -72],
      [5, -53],
      [13, -46],
      [16, -40],
      [16, -4],
      [12, 0],
      [-13, 0],
      [-16, -4],
      [-16, -41],
      [-13, -47],
      [-6, -54],
    ],
    [
      [-4, -65],
      [4, -65],
      [4, -51],
      [10, -45],
      [15, -39],
      [18, -26],
      [18, -7],
      [13, -1],
      [-13, -1],
      [-18, -7],
      [-18, -27],
      [-14, -40],
      [-5, -51],
    ],
    [
      [-5, -82],
      [5, -82],
      [5, -58],
      [9, -54],
      [12, -50],
      [12, -3],
      [9, 0],
      [-10, 0],
      [-13, -3],
      [-13, -50],
      [-8, -55],
      [-5, -58],
    ],
  ]
  const pts = shapes[index % 3],
    min = Math.min(...pts.map((p) => p[1]))
  const dark = ['#64545a', '#684852', '#435b65'][index % 3]
  poly(
    pts.map(([a, b]) => [x + a, base + b]),
    '#18131e',
  )
  poly(
    pts.map(([a, b]) => [x + Math.round(a * 0.89), base + b + 1]),
    dark,
  )
  const hw = [14, 16, 11][index % 3]
  r(x - hw + 1, base - 33, hw * 2 - 2, 30, col)
  r(x - hw + 1, base - 3, hw * 2 - 2, 2, '#6a5363')
  r(x - 5, base + min - 2, 11, 5, '#806076')
  r(x - 5, base + min + 2, 11, 2, '#493543')
  r(x - 5, base + min - 2, 11, 1, '#c89b99')
  r(x - 3, base + min + 5, 2, 11, '#b8a5a1')
  r(x - hw + 2, base - 38, 2, 32, '#b9adac')
  r(
    x - hw + 1,
    base - 26,
    hw * 2 - 2,
    14,
    ['#cfb69a', '#afbdab', '#c6a6ad'][index % 3],
  )
  r(x - hw + 1, base - 25, hw * 2 - 2, 1, '#745663')
  r(x - hw + 1, base - 14, hw * 2 - 2, 1, '#765c68')
  labelMotif(ctx, index, x - 3, base - 23, '#624959')
  if (index % 3 === 0) {
    r(x - 8, base - 30, 2, 4, '#e0c3ab')
    ln(x - 9, base - 11, x - 3, base - 5, '#9b7666')
    ln(x - 3, base - 5, x + 4, base - 11, '#9b7666')
    r(x - 5, base - 56, 10, 2, '#99777a')
  }
  if (index % 3 === 1) {
    r(x - 7, base - 31, 15, 4, '#b7c2a4')
    r(x - 5, base - 32, 10, 2, '#b7c2a4')
    r(x - 6, base - 12, 12, 3, '#b7c2a4')
    r(x + 9, base - 41, 2, 5, '#908897')
  }
  if (index % 3 === 2) {
    for (let k = -8; k <= 8; k += 4) {
      r(x + k, base - 11, 1, 9, '#8a7977')
      r(x + k, base - 44, 1, 8, '#77818b')
    }
    r(x - 6, base - 65, 13, 4, '#89707c')
    r(x - 6, base - 64, 13, 1, '#b18d91')
  }
  ln(x - hw + 3, base - 39, x - 5, base - 49, '#a39491')
  r(x + hw - 3, base - 33, 1, 26, '#6c5662')
}
export function mixedColor(names: readonly string[], vol: readonly number[], ingredientIds?: readonly string[]) {
  let sum = 0,
    acc = [0, 0, 0]
  vol.forEach((v, i) => {
    const hex = tintFor(names[i], ingredientIds?.[i])
    sum += v
    ;[0, 1, 2].forEach(
      (j) => (acc[j] += v * parseInt(hex.slice(1 + j * 2, 3 + j * 2), 16)),
    )
  })
  return sum
    ? 'rgb(' + acc.map((v) => Math.round(v / sum)).join(',') + ')'
    : '#7f7482'
}
export function tumbler(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  amount: number,
  color: string,
  w = 48,
  h = 63,
  shake = 0,
) {
  const { r, ln, poly } = painter(ctx),
    l = x - w / 2,
    t = base - h
  poly(
    [
      [l, t],
      [l + w, t],
      [l + w - 4, base],
      [l + 4, base],
    ],
    'rgba(42,39,53,.33)',
  )
  const fill = Math.max(0, Math.min(0.89, amount))
  const ly = Math.round(base - 4 - fill * (h - 7))
  if (fill > 0.005) {
    poly(
      [
        [l + 3, ly],
        [l + w - 3, ly],
        [l + w - 6, base - 4],
        [l + 6, base - 4],
      ],
      color,
    )
    r(l + 4, ly, w - 8, 1, '#eadbc4')
  }
  const iceY = Math.max(t + 3, ly - 5)
  for (const [dx, dy, sz] of [
    [-9, -1, 11],
    [3, 0, 10],
    [-2, 5, 9],
  ]) {
    const xx = Math.round(x + dx + shake),
      yy = Math.min(base - 18, iceY + dy)
    poly(
      [
        [xx - 3, yy + 2],
        [xx + 4, yy],
        [xx + sz, yy + 5],
        [xx + sz - 3, yy + 11],
        [xx, yy + 12],
      ],
      '#7e8f9b',
    )
    ln(xx - 3, yy + 2, xx + 4, yy, '#d7d7cc')
    ln(xx + 4, yy, xx + sz, yy + 5, '#acbec4')
    ln(xx + sz, yy + 5, xx + sz - 3, yy + 11, '#506979')
  }
  ln(l, t, l + 4, base, '#b5a9b1', 2)
  ln(l + w, t, l + w - 4, base, '#8b8895', 2)
  r(l, t, w, 1, '#dacbd0')
  r(l + 5, base, w - 8, 2, '#c2abb0')
  r(l + 6, base - 3, w - 10, 1, '#897582')
  r(l + 5, t + 5, 1, Math.round(h * 0.35), '#d4c6ca')
  ln(l + 7, t + 13, l + 12, t + 8, '#bcb4b8')
  r(l + w - 5, t + 10, 1, 9, '#918994')
  return ly
}
export function artGlass(
  target: HTMLElement,
  entry: Entry,
  actualIngredients?: readonly { name: string; amount: number; ingredientId?: string; slotId?: string }[],
) {
  const canvas = document.createElement('canvas')
  canvas.width = 106
  canvas.height = 94
  canvas.className = 'glassart'
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', '按实际配比调好的酒')
  target.replaceChildren(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const ingredients =
    actualIngredients?.map(({ name, amount }): [string, number] => [
      name,
      amount,
    ]) ?? recipeData(entry).ingredients
  tumbler(
    ctx,
    52,
    82,
    ingredients.reduce((total, [, amount]) => total + amount, 0) / 255,
    mixedColor(
      ingredients.map((v) => v[0]),
      ingredients.map((v) => v[1]),
      actualIngredients?.every(line => line.slotId && line.ingredientId)
        ? actualIngredients.map(line => line.ingredientId!) : undefined,
    ),
    45,
    59,
  )
  const { r, ln } = painter(ctx)
  r(60, 20, 13, 3, '#b8ae91')
  r(57, 23, 18, 8, menu[entry.key].color)
  r(60, 31, 13, 2, '#ad947a')
  ln(62, 25, 70, 30, '#e5d3a5')
}
