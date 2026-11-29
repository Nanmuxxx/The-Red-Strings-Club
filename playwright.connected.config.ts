import { defineConfig } from '@playwright/test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const baseURL = 'http://127.0.0.1:5298'
export default defineConfig({
  testDir:'./tests/connected', workers:1, retries:0, timeout:90000,
  outputDir:'./test-results/connected/playwright',
  reporter:[['list'],['json',{outputFile:'./test-results/connected/results.json'}]],
  webServer:{
    command:'npm run preview:web -- --port 5298 --strictPort',
    url:baseURL+'/api/bartender/status', reuseExistingServer:false,
    env:{CLUB_LOCAL_DIR:join(tmpdir(),'rsc-v08-test-'+process.pid), DASHSCOPE_API_KEY:'', BARTENDER_V08_SESSION_ATTEMPTS:'0'},
  },
  use:{baseURL,browserName:'chromium',viewport:{width:1280,height:800},reducedMotion:'reduce',screenshot:'only-on-failure'},
})
