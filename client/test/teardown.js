import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

export default async function teardown() {
  await promisify(execFile)(process.execPath, [
    fileURLToPath(new URL('../../server/scripts/cleanup-playwright.js', import.meta.url)), process.env.SOCIALECHO_BROWSER_RUN,
  ], { windowsHide: true })
}
