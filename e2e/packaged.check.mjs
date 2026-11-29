// Smoke test of a packaged app: node e2e/packaged.check.mjs <path to executable> <screenshot.png>
import { _electron as electron } from '@playwright/test'
import { mkdtempSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [executablePath, screenshot] = process.argv.slice(2)
const work = mkdtempSync(join(tmpdir(), 'tom-packaged-'))
const app = await electron.launch({
  executablePath,
  env: { ...process.env, TOM_USER_DATA: join(work, 'profile'), TOM_NO_OPEN: '1' }
})
const page = await app.firstWindow()
await page.waitForSelector('.tom-doc .katex', { timeout: 15000 })
const info = await app.evaluate(({ app }) => ({ version: app.getVersion(), packaged: app.isPackaged }))
const fonts = await page.evaluate(async () => {
  await document.fonts.ready
  return document.fonts.check('11pt "Latin Modern"')
})
console.log(JSON.stringify({ ...info, latinModern: fonts, title: await page.locator('.tom-title').textContent() }))
if (screenshot) await page.screenshot({ path: screenshot })

// PDF export goes through the print page inside the packaged app.
const pdf = join(work, 'welcome.pdf')
await app.evaluate(({ dialog }, filePath) => {
  dialog.showSaveDialog = async () => ({ canceled: false, filePath })
}, pdf)
await page.click('button.export')
await page.waitForFunction(() => document.querySelector('button.export')?.textContent?.trim() === 'Export PDF', null, {
  timeout: 20000,
  polling: 200
})
await page.waitForTimeout(300)
console.log(`PDF: ${statSync(pdf).size} bytes`)
await app.close()
