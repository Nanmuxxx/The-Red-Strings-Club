import {defineConfig} from '@playwright/test'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

// Replay already-recorded replies through the release UI. This process has no paid allowance.
const baseURL = 'http://127.0.0.1:5349'
export default defineConfig({
  testDir:'tests/adaptive-replay', workers:1, retries:0, timeout:60000,
  outputDir:'test-results/adaptive-replay', reporter:'list',
  use:{baseURL,browserName:'chromium',reducedMotion:'reduce',serviceWorkers:'block'},
  webServer:{url:baseURL, command:'npm run preview:web -- --port 5349 --strictPort', reuseExistingServer:false,
    env:{DASHSCOPE_API_KEY:'',BARTENDER_V08_SESSION_ATTEMPTS:'0',CLUB_LOCAL_DIR:join(tmpdir(),'rsc-validation-replay-'+process.pid)}},
})
