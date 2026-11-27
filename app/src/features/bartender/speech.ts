import { byId, reduced } from '../../app/dom'

/** Only completed, validated dialogue reaches this typewriter. */
export function createSpeech() {
  let full = ''
  let timer = 0
  function finish() {
    clearInterval(timer)
    byId('line').textContent = full
  }
  byId('speech').onclick = finish
  return {
    say(text: string, hint: string) {
      clearInterval(timer)
      full = text
      byId('speech').setAttribute('aria-label', text + ' ' + hint)
      byId('speech').title = hint
      if (reduced()) return finish()
      const glyphs = Array.from(text)
      let shown = 0
      byId('line').textContent = ''
      timer = window.setInterval(() => {
        shown = Math.min(glyphs.length, shown + (glyphs.length > 100 ? 3 : 1))
        byId('line').textContent = glyphs.slice(0, shown).join('')
        if (shown === glyphs.length) clearInterval(timer)
      }, 28)
    },
    finish,
  }
}
