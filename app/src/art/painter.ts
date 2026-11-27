export function painter(ctx: CanvasRenderingContext2D) {
  ctx.imageSmoothingEnabled = false
  function r(x: number, y: number, w: number, h: number, col: string) {
    ctx.fillStyle = col
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  function ln(
    x: number,
    y: number,
    x2: number,
    y2: number,
    col: string,
    width = 1,
  ) {
    const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y))
    for (let i = 0; i <= n; i++)
      r(
        x + ((x2 - x) * i) / (n || 1),
        y + ((y2 - y) * i) / (n || 1),
        width,
        width,
        col,
      )
  }
  function poly(points: readonly (readonly number[])[], col: string) {
    const lo = Math.ceil(Math.min(...points.map((p) => p[1]))),
      hi = Math.floor(Math.max(...points.map((p) => p[1])))
    for (let y = lo; y <= hi; y++) {
      const xx: number[] = []
      points.forEach(([x1, y1], i) => {
        const [x2, y2] = points[(i + 1) % points.length]
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y))
          xx.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1))
      })
      xx.sort((a, b) => a - b)
      for (let i = 0; i + 1 < xx.length; i += 2)
        r(
          Math.ceil(xx[i]),
          y,
          Math.max(1, Math.floor(xx[i + 1]) - Math.ceil(xx[i]) + 1),
          1,
          col,
        )
    }
  }
  return { r, ln, poly }
}
