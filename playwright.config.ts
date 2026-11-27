import { defineConfig } from '@playwright/test'

const testPort = Number(process.env.RSC_TEST_PORT || 5194)
if (!Number.isInteger(testPort) || testPort < 1024 || testPort > 65535) throw Error('Invalid test port')
const baseURL = 'http://127.0.0.1:' + testPort

const projects = ['baseline', 'foundation', 'bartender','advanced'].flatMap(version =>
  ['desktop', 'mobile'].map(device => ({
    name: version + '-' + device,
    testMatch: version === 'advanced' ? '**/advanced*.spec.ts' : version === 'bartender' ? '**/bartender.spec.ts'
      : version === 'baseline' ? '**/club.spec.ts' : ['**/club.spec.ts', '**/archive.spec.ts'],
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
  webServer: {
    command: 'npm run dev -- --port ' + testPort + ' --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
  use: { baseURL, reducedMotion: 'reduce', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
})
