const prefix = 'red-strings-member:'
let active: string | null = null

export function currentMember() { return active }
export function selectMember(id: string | null) {
  if (active === id) return
  active = id
  window.dispatchEvent(new Event('connected-scope'))
}

function namespace(owner: string | null) {
  return owner === null ? '' : prefix + encodeURIComponent(owner) + ':'
}

export function storageFor(owner: string | null): Storage {
  const source = window.localStorage
  const scope = namespace(owner)
  const visible = (key: string) => scope ? key.startsWith(scope) : key.startsWith('red-strings-') && !key.startsWith(prefix)
  function keys() {
    return Array.from({length: source.length}, (_, i) => source.key(i)).filter((k): k is string => k !== null && visible(k))
  }
  function changed(key: string) {
    if (active === owner) window.dispatchEvent(new CustomEvent('connected-local-write', {detail: key}))
  }
  return {
    get length() { return keys().length },
    key: i => keys()[i]?.slice(scope.length) ?? null,
    getItem: key => visible(scope + key) ? source.getItem(scope + key) : null,
    setItem(key, value) {
      if (!visible(scope + key)) throw Error('不能写入其他资料柜。')
      source.setItem(scope + key, value); changed(key)
    },
    removeItem(key) { if (visible(scope + key)) {source.removeItem(scope + key); changed(key)} },
    clear() { for (const key of keys()) source.removeItem(key); changed('') },
  }
}
export function currentStorage() { return storageFor(active) }

/** Translate only the active account's cross-tab repository changes for the V0.7 scene listeners. */
export function scopedKey(key: string | null) {
  const scope = namespace(active)
  if (key === null) return null
  if (scope && key.startsWith(scope)) return key.slice(scope.length)
  if (!scope && !key.startsWith(prefix)) return key
  return undefined
}
