import { createHash } from 'node:crypto'
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const web = fileURLToPath(new URL('../dist/web', import.meta.url))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const icons = [192, 512].map(size => ({
  src: '/glass-' + size + '.png', sizes: size + 'x' + size, type: 'image/png', purpose: 'any maskable',
}))
for (const icon of icons) {
  await copyFile(new URL('../platform/icons' + icon.src, import.meta.url), path.join(web, icon.src))
}
await writeFile(path.join(web, 'manifest.webmanifest'), JSON.stringify({
  id: '/', start_url: '/', scope: '/', name: '红弦俱乐部 The Red Strings Club', short_name: '红弦俱乐部',
  lang: 'zh-CN', display: 'standalone', theme_color: '#100d18', background_color: '#100d18', icons,
}))

const entries = []
for (const entry of await readdir(web, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || entry.name === 'sw.js') continue
  const file = path.join(entry.parentPath, entry.name)
  const bytes = await readFile(file)
  entries.push({ path: path.relative(web, file).split(path.sep).join('/'), bytes: bytes.length, sha256: hash(bytes) })
}
entries.sort((a, b) => a.path < b.path ? -1 : 1)
const shell = {}
const optional = {}
for (const asset of entries) {
  const url = asset.path === 'index.html' ? '/' : '/' + asset.path
  if (/\.m4a$|\/fusion-zh-hans-/.test(url)) continue
  const group = /\/(rainy|midnight)-/.test(url) ? optional : shell
  group[url] = asset.sha256
}
const template = await readFile(new URL('../platform/pwa/sw.template.js', import.meta.url), 'utf8')
const version = hash(JSON.stringify({ entries, shell, optional }) + template).slice(0, 24)
const worker = template.replace('__VERSION__', JSON.stringify(version))
  .replace('__SHELL__', JSON.stringify(shell)).replace('__OPTIONAL__', JSON.stringify(optional))
await writeFile(path.join(web, 'sw.js'), worker)
entries.push({ path: 'sw.js', bytes: Buffer.byteLength(worker), sha256: hash(worker) })
let portable = null
try {
  const bytes = await readFile(path.resolve(web, '../portable/index.html'))
  portable = { bytes: bytes.length, sha256: hash(bytes) }
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}
await writeFile(path.join(web, '../sizes.json'), JSON.stringify({
  portable, webBytes: entries.reduce((sum, file) => sum + file.bytes, 0),
  version, entries, shell: Object.keys(shell), optional: Object.keys(optional),
}, null, 2) + '\n')
