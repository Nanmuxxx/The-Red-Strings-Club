// Element types follow the stable scene markup in app/index.html.
const tags = {
  barNav: 'button',
  act: 'span',
  savedNav: 'button',
  music: 'button',
  playGlyph: 'span',
  main: 'main',
  club: 'section',
  setBack: 'canvas',
  sign: 'canvas',
  actor: 'img',
  setFront: 'canvas',
  talk: 'div',
  aiMode: 'span',
  talkLanguage: 'button',
  storyLabel: 'label',
  storyExamples: 'div',
  cloudConsent: 'div',
  consentNote: 'p',
  consentSend: 'button',
  consentLocal: 'button',
  talkChoices: 'div',
  suggestionPreview: 'div',
  previewTitle: 'p',
  previewStrings: 'div',
  previewReason: 'p',
  acceptSuggestion: 'button',
  cancelTalk: 'button',
  retryTalk: 'button',
  useLocal: 'button',
  manualTune: 'button',
  clearTalk: 'button',
  speech: 'button',
  line: 'span',
  write: 'div',
  story: 'textarea',
  count: 'span',
  toMood: 'button',
  storyError: 'p',
  tune: 'section',
  tuneTitle: 'h2',
  echoTune: 'p',
  strings: 'canvas',
  stringKeys: 'div',
  tuneSelected: 'label',
  weaker: 'button',
  tuneRange: 'input',
  stronger: 'button',
  levelNumber: 'output',
  makeLead: 'button',
  tuneRecipe: 'h3',
  tuneSummary: 'p',
  tuneParts: 'div',
  tuneReason: 'p',
  soft: 'button',
  hard: 'button',
  edit: 'button',
  toMix: 'button',
  recipeModeLabel: 'div',
  advancedMode: 'button',
  legacyMode: 'button',
  openPantry: 'button',
  quickPantry: 'dialog',
  preferenceFields: 'div',
  limitPantry: 'input',
  availablePicker: 'div',
  excludedPicker: 'div',
  allergenFields: 'div',
  limitTools: 'input',
  toolFields: 'div',
  closePantry: 'button',
  clearPantry: 'button',
  applyPantry: 'button',
  formulaNotes: 'details',
  formulaReasons: 'ul',
  candidateChoice: 'select',
  mix: 'section',
  flavorMeter: 'div',
  flavorTracks: 'div',
  mixVolume: 'output',
  bottleOptions: 'details',
  bottleSwaps: 'div',
  mixCheck: 'p',
  adjustMix: 'button',
  practice: 'button',
  practiceSlip: 'dialog',
  practiceResult: 'p',
  practiceReason: 'p',
  closePractice: 'button',
  mixCanvas: 'canvas',
  bottleArea: 'div',
  mixTitle: 'div',
  mixSpeech: 'h2',
  mixReason: 'p',
  amounts: 'div',
  take: 'button',
  standard: 'button',
  resetMix: 'button',
  backChoice: 'button',
  result: 'section',
  backMood: 'button',
  recipeNo: 'span',
  recipeHeading: 'div',
  drinkName: 'h2',
  receiptStory: 'p',
  largeGlass: 'div',
  drinkFlavor: 'p',
  chordReceipt: 'p',
  reason: 'p',
  equipment: 'p',
  ingredients: 'div',
  steps: 'ol',
  swap: 'p',
  save: 'button',
  export: 'button',
  again: 'button',
  shelf: 'section',
  shelfTitle: 'h2',
  list: 'div',
  leaveShelf: 'button',
  credits: 'button',
  license: 'dialog',
  licenseBody: 'pre',
  closeCredits: 'button',
  toast: 'div',
  audio: 'audio',
  fontLicenses: 'script',
  keepStory: 'input',
  ageGate: 'dialog',
  ageConfirm: 'button',
  ageCancel: 'button',
  allergens: 'p',
} as const

type ClubElement<K extends keyof typeof tags> =
  HTMLElementTagNameMap[(typeof tags)[K]]

export function byId<K extends keyof typeof tags>(id: K): ClubElement<K> {
  const el = document.getElementById(id)
  if (!el || el.localName !== tags[id])
    throw new Error(`Invalid scene element: ${id}`)
  return el as ClubElement<K>
}

export function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  value: string,
  cls = '',
) {
  const el = document.createElement(tag)
  el.textContent = value
  if (cls) el.className = cls
  return el
}

export const reduced = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches
let toastTimer = 0
export function flash(message: string) {
  const toast = byId('toast')
  toast.textContent = message
  toast.hidden = false
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.hidden = true
  }, 2400)
}
