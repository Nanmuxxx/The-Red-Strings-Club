import { painter } from './painter'
const sprites = new Map<string, HTMLCanvasElement>()
const rgb = (hex: string) => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16))
function ink(color: string, toward: string, ratio: number) {
  const a = rgb(color), b = rgb(toward)
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * ratio).toString(16).padStart(2, '0')).join('')
}

const profiles = [
  [[4,0],[4,17],[9,21],[16,28],[17,34],[17,70],[14,74]],
  [[4,0],[4,12],[8,17],[13,19],[17,26],[19,37],[19,58],[15,64]],
  [[4,0],[4,26],[8,29],[12,34],[12,81],[9,84]],
]

export function bottle(color: string, index: number) {
  const outline = profiles[index % profiles.length], height = outline[outline.length - 1][1]
  const key = color + ':' + (index % profiles.length)
  const cached = sprites.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = 44
  canvas.height = height + 4
  const ctx = canvas.getContext('2d')!
  const {r: rect, ln: line, poly} = painter(ctx), center = 22
  const outlineColor = '#251c29', dark = ink(color,'#211a26',.60)
  for (let y = 0; y < height; y++) {
    const i = outline.findIndex(point => point[1] > y)
    const [ax,ay] = outline[i-1], [bx,by] = outline[i]
    const width = Math.round(ax + (bx-ax)*(y-ay)/(by-ay))
    rect(center-width,y,width*2+1,1,outlineColor)
    rect(center-width+1,y,width*2-1,1,dark)
    rect(center-width+2,y,Math.max(1,width-5),1,ink(color,'#1a1c28',.35))
    if (y>height*.44 && y<height-3) {
      rect(center-width+3,y,width*2-6,1,ink(color,'#362636',.2))
      rect(center+width-4,y,2,1,dark)
    }
    if (y>6 && y<height-5 && (y < height*.40 || y>height*.46))
      rect(center-width+2,y,y < 16 ? 1 : 2,1,ink(color,'#e4d5bb',.47))
  }
  const paper = ['#dbc2a1','#aeb599','#d5bbb1'][index%3], motif=ink(color,'#37232b',.65)
  const labelW = [24,29,17][index%3], ly = height-29
  poly([[center-labelW/2,ly+2],[center-4,ly],[center+labelW/2,ly+2],[center+labelW/2,ly+18],[center+3,ly+20],[center-labelW/2,ly+18]],paper)
  rect(center-labelW/2+1,ly+3,labelW-2,1,'#977965')
  rect(center-labelW/2+1,ly+16,labelW-2,1,'#977965')
  // Three original maker's marks, legible in silhouette at one pixel.
  if (index % 3 === 0) {
    line(center-5,ly+11,center,ly+5,motif)
    line(center,ly+5,center+5,ly+11,motif)
    line(center-5,ly+11,center+5,ly+11,motif)
    rect(center-2,ly+13,5,1,motif)
  } else if(index % 3 === 1) {
    poly([[center-6,ly+13],[center-5,ly+8],[center+5,ly+5],[center+3,ly+10]],motif)
    line(center-6,ly+13,center+3,ly+7,paper)
  } else {
    line(center,ly+5,center,ly+14,motif)
    line(center-4,ly+8,center+3,ly+11,motif)
    line(center+4,ly+8,center-3,ly+11,motif)
  }
  rect(center-6,2,12,4,'#896b63')
  rect(center-6,2,12,1,'#ead6a9')
  for(let x=center-5;x<center+5;x+=3) rect(x,3,1,2,'#bc9780')
  rect(center-4,10,8,3,ink(color,'#f1c889',.35))
  rect(center-6,height-2,12,1,ink(color,'#e7d4b2',.28))
  sprites.set(key, canvas)
  return canvas
}
