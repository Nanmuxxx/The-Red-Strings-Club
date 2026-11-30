// Start the five-request loopback preview without copying any provider credentials.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv, preview } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = process.argv[2]
if (!source) throw new Error('Pass the directory containing the authorized Beijing .env.local.')
if (!existsSync(resolve(root, 'dist/web/index.html'))) throw new Error('Build the Web edition first.')
const provider = loadEnv('web', resolve(source), ['DASHSCOPE_', 'QWEN_BEIJING_WORKSPACE'])
if (!provider.DASHSCOPE_API_KEY) throw new Error('The selected configuration has no server key.')
process.chdir(root)
Object.assign(process.env, provider, {
  QWEN_MODEL: 'qwen-flash',
  BARTENDER_V08_SESSION_ATTEMPTS: '5',
  BARTENDER_LOCAL_GRANT_DIR: resolve(root, '.local/polyphonic-owner/attempts'),
  CLUB_LOCAL_DIR: resolve(root, '.local/polyphonic-owner/club'),
})
const server = await preview({mode:'web', preview:{host:'127.0.0.1', port:5375, strictPort:true}})
server.printUrls()
