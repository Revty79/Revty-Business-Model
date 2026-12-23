import { defineConfig } from '@playwright/test'
import { localProfile } from './infrastructure/local-db.js'
const origin = process.env.APP_ORIGIN
localProfile('test', true)
if (origin !== 'http://127.0.0.1:' + (process.env.TEST_PORT ?? '4397'))
  throw Error('Use the local test origin')
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 45000,
  reporter: 'list',
  use: {
    baseURL: origin,
    browserName: 'chromium',
    viewport: { width: 1440, height: 980 },
    trace: 'off',
  },
  webServer: {
    command: 'node dist/apps/api/src/server.js',
    url: origin + '/api/state',
    reuseExistingServer: false,
    timeout: 30000,
  },
})
