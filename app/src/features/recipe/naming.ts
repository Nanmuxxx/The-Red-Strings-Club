import { byId, node } from '../../app/dom'
import { parseNarrative } from '../../services/ai/narrative'
import type { Receipt } from './receipt'

export function createNaming(repaint: () => void) {
  const panel = node('details', '', 'naming')
  const label = node('summary', '请 Isack 题名')
  const disclosure = node(
    'p',
    '将本杯实倒原料、估计风味和已确认六弦交给北京千问。生成的酒名和题签会随酒单收藏。',
    'fine',
  )
  const include = node('input', '')
  include.type = 'checkbox'
  const opt = node('label', '', 'storyConsent')
  const preview = node('span', '')
  opt.append(include, preview)
  const button = node('button', '发送这杯，请酒保题名', 'ghost')
  button.id = 'nameWithIsack'
  const status = node('p', '', 'fine')
  status.setAttribute('role', 'status')
  panel.append(label, disclosure, opt, button, status)
  byId('keepStory').parentElement!.before(panel)
  let active: AbortController | null = null
  function close() {
    active?.abort()
    active = null
    panel.hidden = true
    panel.open = false
    button.onclick = null
  }
  function open(receipt: Receipt, summary: string, available: boolean) {
    close()
    const drink = receipt.drink
    if (receipt.from !== 'mix' || drink.schemaVersion === '1.0' || drink.narrative || !available) return
    panel.hidden = false
    button.disabled = false
    status.textContent = ''
    opt.hidden = !summary
    include.checked = false
    preview.textContent = '也使用这段故事摘要写题记，并允许收藏题记：“' + summary + '”'
    button.onclick = async () => {
      if (active) return
      const controller = new AbortController()
      active = controller
      button.disabled = true
      status.textContent = 'Isack 正在写题签。'
      try {
        const response = await fetch((import.meta.env.VITE_BARTENDER_API_ORIGIN || '') + '/api/bartender/narrative', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'omit',
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
          body: JSON.stringify({
            requestId: crypto.randomUUID(),
            consent: true,
            summary: include.checked ? summary : '',
            recipe: drink.baseRecipeId,
            ...(drink.schemaVersion === '3.0' ? {
              strings: drink.confirmedEmotion.strings.map(({ labelZh, confirmedIntensity }) => ({labelZh, confirmedIntensity})),
            } : { levels: drink.confirmedEmotion.levels, lead: drink.confirmedEmotion.lead }),
            lines: drink.ingredients.map((p) => ({
              slotId: p.slotId,
              ingredientId: p.ingredientId,
              ml: p.amount,
            })),
            adultConfirmed: drink.ingredientConstraints.adultConfirmed,
          }),
        })
        if (!response.ok || response.headers.get('X-Bartender-Source') !== 'qwen')
          throw new Error('unavailable')
        const narrative = parseNarrative(await response.json())
        if (active !== controller) return
        receipt.drink = { ...drink, name: narrative.name, narrative }
        repaint()
        close()
      } catch {
        if (active === controller)
          status.textContent = '题签暂未写成。已保留本地酒名和风味，可直接收藏。'
      } finally {
        if (active === controller) {
          active = null
          button.disabled = false
        }
      }
    }
  }
  return { open, close }
}
