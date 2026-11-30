import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { connectedPlugin } from './server/connected/vite'
import { bartenderPlugin } from './server/vite'

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url))

function webEdition(): Plugin {
  return {
    name: 'web-edition',
    transformIndexHtml: {
      order: 'pre',
      handler: (html, context) => html.replace('isack-0.png?inline', 'isack-0.png')
        .replace('</head>', context.server ? '</head>' : '<link rel="manifest" href="/manifest.webmanifest"></head>')
        .replace('<main id="main"', '<p class="fine" id="platformNotice" role="status" hidden></p><main id="main"')
        .replace('</body>', '<script type="module" src="/src/platform/pwa.js"></script></body>'),
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff')
        res.setHeader('Referrer-Policy', 'no-referrer')
        res.setHeader('X-Frame-Options', 'DENY')
        res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'")
        if (!req.url?.startsWith('/api/')) {
          res.setHeader('Cache-Control', req.url?.startsWith('/assets/')
            ? 'public, max-age=31536000, immutable' : 'public, no-cache')
        }
        next()
      })
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const web = mode === 'web'
  const aiOrigin = loadEnv(mode, path('.'), 'VITE_BARTENDER_API_ORIGIN').VITE_BARTENDER_API_ORIGIN
  if (aiOrigin && (new URL(aiOrigin).origin !== aiOrigin || !aiOrigin.startsWith('https://')))
    throw new Error('VITE_BARTENDER_API_ORIGIN must be an HTTPS origin without a path or credentials')
  return {
    root: 'app',
    base: web ? '/' : './',
    publicDir: false,
    resolve: { alias: { '@edition-fonts': path('./app/src/styles/' + (web ? 'web' : 'portable') + '-fonts.css') } },
    server: {
      cors: false,
      fs: {
        allow: [path('./app'), path('./node_modules')],
        deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/server/**', '**/vite.config.*'],
      },
    },
    plugins: [
      web ? webEdition() : viteSingleFile(),
      ...(command === 'serve' ? [connectedPlugin(), bartenderPlugin(loadEnv(mode, path('.'), ['DASHSCOPE_', 'QWEN_', 'BARTENDER_']), web)] : []),
    ],
    build: {
      outDir: web ? '../dist/web' : mode === 'qianwen' ? '../dist/qianwen' : '../dist/portable',
      emptyOutDir: true,
      assetsInlineLimit: web ? 0 : () => true,
    },
  }
})
