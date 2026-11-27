import { defineConfig, devices } from '@playwright/test'
const baseURL = 'http://127.0.0.1:5287'
export default defineConfig({
  // Installing and launching the PWA changes the frontmost native window.
  // Keep timed pour gestures on the foreground browser throughout this matrix.
  testDir: './tests/editions', testMatch: '*.spec.ts', workers: 1, timeout: 35000, retries: 0,
  outputDir: './test-results/editions/playwright',
  reporter: [['list'], ['json', { outputFile: './test-results/editions/matrix.json' }]],
  webServer: {command:'npm run preview:web -- --port 5287 --strictPort', url:baseURL+'/api/bartender/status', reuseExistingServer: false,
    env:{DASHSCOPE_API_KEY:'', BARTENDER_SESSION_ATTEMPTS:'0'} },
  use: { baseURL, screenshot: 'only-on-failure' },
  projects: [
    {name:'Chromium desktop', use:{browserName:'chromium',viewport:{width:1440,height:900}}},
    {name:'Firefox desktop', use:{browserName:'firefox',viewport:{width:1024,height:768}}},
    {name:'WebKit desktop', use:{browserName:'webkit',viewport:{width:1280,height:800}}},
    {name:'iPhone emulation', use:{...devices['iPhone 13'],browserName:'webkit'}},
    {name:'Android emulation', use:{...devices['Pixel 7'],browserName:'chromium'}},
    {name:'320px reduced', use:{...devices['Pixel 7'],browserName:'chromium',viewport:{width:320,height:568},reducedMotion:'reduce'}},
    {name:'landscape touch', use:{...devices['iPhone 13 landscape'],browserName:'webkit', viewport:{width:844,height:390}}},
  ].map(project => ({ ...project, testIgnore: [
    ...(project.name === 'Chromium desktop' ? [] : ['**/pwa.spec.ts']),
    ...(['Firefox desktop', 'WebKit desktop'].includes(project.name) ? [] : ['**/rooms.spec.ts']),
  ] })) as import('@playwright/test').PlaywrightTestConfig['projects'],
})
