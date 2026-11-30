import { brand } from '../../app/brand'
import { flash, node } from '../../app/dom'
import { artGlass } from '../../art'
import { receiptDetails, type Receipt } from './receipt'

export function exportReceipt(current: Receipt, options = { includeStory: false, includeNote: false }) {
  const spec = current.drink
  const { entry, category, flavor, chord, storyLine, reason, equipment, subtitle } =
    receiptDetails({ ...current, story: options.includeStory ? current.story : '' })
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 4096
  const c = canvas.getContext('2d')!,
    serif = 'Fusion',
    sans = 'Fusion'
  c.fillStyle = '#f0e4d1'
  c.fillRect(0, 0, 900, canvas.height)
  c.fillStyle = '#321522'
  c.fillRect(0, 0, 900, 206)
  c.fillStyle = '#ef98ab'
  c.font = '30px VT'
  c.fillText(brand.englishName.toUpperCase() + '   /   RECIPE SLIP   /   ' + brand.bartender, 52, 59)
  c.font = 'bold 64px ' + serif
  c.fillStyle = '#e9cbd0'
  c.fillText(spec.name, 50, 154, 603)
  const temp = node('div', '')
  artGlass(temp, entry, spec.ingredients)
  c.imageSmoothingEnabled = false
  c.drawImage(temp.querySelector('canvas')!, 670, 32, 174, 165)
  let y = 251
  function paragraph(txt: string, font: string, color: string, leading = 39) {
    c.font = font
    c.fillStyle = color
    let line = ''
    for (const ch of txt) {
      if (ch === '\n') {
        c.fillText(line, 52, y)
        y += leading
        line = ''
        continue
      }
      if (line && c.measureText(line + ch).width > 785) {
        c.fillText(line, 52, y)
        y += leading
        line = ''
      }
      line += ch
    }
    if (line) {
      c.fillText(line, 52, y)
      y += leading
    }
  }
  function rule() {
    c.fillStyle = '#bba58c'
    c.fillRect(52, y, 796, 1)
    y += 42
  }
  paragraph(category + '　/　' + flavor, 'bold 26px ' + sans, '#784238')
  if (chord) paragraph(chord, '24px ' + sans, '#844051')
  paragraph(storyLine, '26px ' + serif, '#4c3b32')
  if (options.includeNote && subtitle) paragraph(subtitle, '24px ' + serif, '#784238')
  paragraph(reason, '23px ' + sans, '#66544b')
  y += 4
  rule()
  paragraph(spec.schemaVersion==='1.0' ? '一人份　·　玻璃杯、量匙、长勺' : '一人份　·　' + equipment, 'bold 26px ' + sans, '#42332c')
  for (const { name: n, amount: v } of spec.ingredients) {
    c.font = '25px ' + sans
    c.fillStyle = '#3f332e'
    c.fillText(n, 52, y)
    c.textAlign = 'right'
    c.fillText(v + ' mL', 845, y)
    c.textAlign = 'left'
    y += 40
  }
  if (spec.schemaVersion === '1.0') paragraph('冰块　半杯', '23px ' + sans, '#66544b')
  rule()
  spec.steps.forEach((step, i) =>
    paragraph(i + 1 + '　' + step, '25px ' + sans, '#3f332e', 40),
  )
  y += 8
  if (spec.alternatives.length) paragraph(
    (spec.schemaVersion !== '1.0' ? '实倒记录　' : '手边替换　') + spec.alternatives.join(' '),
    '23px ' + sans,
    '#66544b',
  )
  paragraph(
    '标准量匙　1 汤匙约 15 mL，1 茶匙约 5 mL。',
    '23px ' + sans,
    '#66544b',
  )
  paragraph(spec.allergenNotes.join(' '), '23px ' + sans, '#66544b')
  const final = document.createElement('canvas')
  final.width = 900
  final.height = y + 20
  final.getContext('2d')!.drawImage(canvas, 0, 0)
  final.toBlob((blob) => {
    if (!blob) {
      flash('图片导出失败，请使用截图保存')
      return
    }
    const url = URL.createObjectURL(blob),
      link = document.createElement('a')
    link.href = url
    link.download = spec.name + '-' + brand.slipFilename + '.png'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }, 'image/png')
}
