import { node } from '../app/dom'

export const note = (text: string) => node('p', text, 'member-note')

export function button(text: string, click: () => void, id = '', style = '') {
  const el = node('button', text, 'member-button ' + style)
  el.type = 'button'
  el.onclick = click
  if (id) el.id = id
  return el
}

export function field(title: string, input: HTMLElement) {
  const label = node('label', title, 'member-field')
  label.append(input)
  return label
}

export function checkbox(title: string, checked: boolean, id: string) {
  const input = node('input', '')
  input.type = 'checkbox'
  input.id = id
  input.checked = checked
  const label = node('label', '', 'member-check')
  label.append(input, document.createTextNode(title))
  return { input, label }
}

export function group(title: string, ...children: HTMLElement[]) {
  const block = node('section', '', 'member-group')
  block.append(node('h3', title), ...children)
  return block
}

export function download(name: string, json: string) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }))
  const a = node('a', '')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
