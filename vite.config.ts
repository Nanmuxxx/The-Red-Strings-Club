import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { bartenderPlugin } from './server/vite'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig(({ command, mode }) => ({
  root: 'app',
  base: './',
  publicDir: false,
  server: {
    cors: false,
    fs: {
      allow: [fileURLToPath(new URL('./app', import.meta.url)), fileURLToPath(new URL('./node_modules', import.meta.url))],
      deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/server/**', '**/vite.config.*'],
    },
  },
  plugins: [
    viteSingleFile(),
    ...(command === 'serve' ? [bartenderPlugin(loadEnv(mode, root, ['DASHSCOPE_', 'QWEN_', 'BARTENDER_']))] : []),
  ],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    assetsInlineLimit: () => true,
  },
}))
