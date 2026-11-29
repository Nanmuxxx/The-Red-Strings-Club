import {defineConfig} from 'vite'

export default defineConfig({
  publicDir:false,
  build:{ssr:'server/production-bartender.ts',outDir:'dist/bartender',emptyOutDir:true},
})
