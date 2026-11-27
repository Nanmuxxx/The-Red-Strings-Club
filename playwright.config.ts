import { defineConfig } from '@playwright/test'

const projects = ['baseline', 'foundation'].flatMap(version =>
  ['desktop', 'mobile'].map(device => ({
    name: version + '-' + device,
    testIgnore: version === 'baseline' ? '**/archive.spec.ts' : undefined,
    use: {
      browserName: 'chromium' as const,
      viewport: device === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      isMobile: device === 'mobile',
      hasTouch: device === 'mobile',
    },
  })),
)

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45000,
  workers: 2,
  retries: 0,
  reporter: 'list',
  projects,
  use: { reducedMotion: 'reduce', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
})
