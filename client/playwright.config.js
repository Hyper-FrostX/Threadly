import { randomBytes, randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

const run = process.env.SOCIALECHO_BROWSER_RUN ||= randomUUID().replaceAll('-', '')
const uri = new URL(process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017')
uri.pathname = '/socialecho_browser_' + run
const uploads = join(tmpdir(), 'socialecho_browser_' + run)
const apiPort = Number(process.env.SOCIALECHO_TEST_API_PORT || 5108)
const uiPort = Number(process.env.SOCIALECHO_TEST_UI_PORT || 5188)
const client = 'http://localhost:' + uiPort
const apiUrl = 'http://localhost:' + apiPort
const executablePath = process.env.SOCIALECHO_BROWSER_EXECUTABLE
process.env.SOCIALECHO_BROWSER_API = apiUrl + '/api'

export default defineConfig({
  testDir: './test',
  timeout: 45000,
  expect: { timeout: 8000 },
  workers: 1,
  globalTeardown: './test/teardown.js',
  use: {
    baseURL: client, browserName: 'chromium',
    actionTimeout: 12000,
    launchOptions: executablePath ? { executablePath } : {},
    trace: 'retain-on-failure', screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'node ../server/index.js', url: apiUrl + '/api/health', timeout: 30000,
      env: { HOST: 'localhost', PORT: String(apiPort), NODE_ENV: 'test', CLIENT_URL: client,
        MONGO_URI: uri.href, UPLOAD_DIR: uploads, JWT_SECRET: randomBytes(48).toString('hex') },
    },
    {
      command: 'node node_modules/vite/bin/vite.js --host localhost --port ' + uiPort + ' --strictPort',
      url: client, timeout: 30000, env: { VITE_API_URL: apiUrl + '/api' },
    },
  ],
})
