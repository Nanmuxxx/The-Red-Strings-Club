import { defineConfig } from '@playwright/test'

// A separate, explicitly invoked suite. The normal regression never calls a paid model.
export default defineConfig({
  testDir: 'tests/live',
  timeout: 240_000,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5183', reducedMotion: 'reduce' },
})
