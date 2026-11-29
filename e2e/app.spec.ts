import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let app: ElectronApplication
let page: Page
let workDir: string

test.beforeEach(async () => {
  workDir = mkdtempSync(join(tmpdir(), 'tom-e2e-'))
  app = await electron.launch({
    args: ['.'],
    env: { ...process.env, TOM_USER_DATA: join(workDir, 'profile') }
  })
  page = await app.firstWindow()
  // Playwright forces a light colour scheme by default; let the app follow nativeTheme.
  await page.emulateMedia({ colorScheme: null })
  await page.waitForSelector('.page .katex')
})

test.afterEach(async () => {
  // Skip the unsaved-changes guard so the app closes immediately.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
  await app.close()
})

async function clickMenu(id: string): Promise<void> {
  await app.evaluate(({ Menu }, itemId) => Menu.getApplicationMenu()!.getMenuItemById(itemId)!.click(), id)
}

async function replaceSource(text: string): Promise<void> {
  await page.click('.cm-content')
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText(text)
}

test('shows the welcome document rendered on first launch', async () => {
  await expect(page.locator('.page h1')).toHaveText('Welcome to Type-o-maths')
  await expect(page.locator('.statusbar .errors')).toHaveText('1 formula error')
  await page.screenshot({ path: 'test-results/welcome.png' })
})

test('updates the preview immediately while typing', async () => {
  await replaceSource('# Title\n\n')
  await page.keyboard.type('$F = ma$')
  await expect(page.locator('.page .katex')).toHaveCount(1, { timeout: 500 })

  // Latency between a keystroke and the preview update.
  await page.evaluate(() => {
    const w = window as unknown as { keyAt: number; latency: number }
    w.latency = -1
    window.addEventListener('keydown', () => (w.keyAt = performance.now()), { capture: true, once: true })
    new MutationObserver((_m, obs) => {
      obs.disconnect()
      w.latency = performance.now() - w.keyAt
    }).observe(document.querySelector('.page')!, { subtree: true, childList: true, characterData: true })
  })
  await page.keyboard.type('x')
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { latency: number }).latency))
    .toBeGreaterThan(0)
  const latency = await page.evaluate(() => (window as unknown as { latency: number }).latency)
  console.log(`keystroke → preview: ${latency.toFixed(1)} ms`)
  expect(latency).toBeLessThan(100)

  const t0 = Date.now()
  await page.keyboard.type(' and $\\sqrt{2}$')
  await expect(page.locator('.page .katex')).toHaveCount(2)
  expect(Date.now() - t0).toBeLessThan(2000)
})

test('keeps rendering after a LaTeX error', async () => {
  await replaceSource('Broken $\\frac{1}{$ and **still bold**')
  await expect(page.locator('.page .math-error')).toHaveCount(1)
  await expect(page.locator('.page strong')).toHaveText('still bold')
})

test('saves with a dialog, then autosaves', async () => {
  const file = join(workDir, 'exercise.md')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog
  }, file)

  await replaceSource('# Exercise\n')
  await expect(page.locator('.status')).toContainText('Not saved yet')
  await clickMenu('file-save')
  await expect(page.locator('.status')).toHaveText('Saved')
  expect(readFileSync(file, 'utf8')).toBe('# Exercise\n')
  const windowTitle = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle())
  expect(await windowTitle()).toBe('exercise.md — Type-o-maths')

  await page.keyboard.type('More text')
  await expect(page.locator('.status')).toHaveText('Edited')
  expect(await windowTitle()).toBe('• exercise.md — Type-o-maths')
  await expect(page.locator('.status')).toHaveText('Saved', { timeout: 3000 })
  expect(readFileSync(file, 'utf8')).toBe('# Exercise\nMore text')
  expect(existsSync(join(workDir, '.exercise.md.tmp'))).toBe(false)
})

test('follows the dark appearance', async () => {
  await clickMenu('appearance-dark')
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
    .toBe('rgb(27, 28, 31)')
  // The page itself stays black on white.
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.page')!).backgroundColor)).toBe(
    'rgb(255, 255, 255)'
  )
  await page.screenshot({ path: 'test-results/welcome-dark.png' })
})

test('scrolls the preview along with the editor', async () => {
  const sections = Array.from({ length: 40 }, (_, i) => `## Section ${i}\n\nText with $x_{${i}}$.\n`)
  await replaceSource(sections.join('\n'))
  await expect(page.locator('.page h2')).toHaveCount(40)
  await page.locator('.cm-scroller').evaluate((el) => (el.scrollTop = el.scrollHeight / 2))
  await expect.poll(() => page.locator('.preview').evaluate((el) => el.scrollTop)).toBeGreaterThan(200)

  // The heading at the top of the editor is the one at the top of the preview.
  const editorTop = await page.evaluate(() => {
    const scroller = document.querySelector('.cm-scroller')!.getBoundingClientRect()
    const lines = [...document.querySelectorAll('.cm-line')].filter((l) => l.getBoundingClientRect().top >= scroller.top)
    return lines.find((l) => l.textContent!.startsWith('## Section'))!.textContent!.replace('## ', '')
  })
  const previewTop = await page.evaluate(() => {
    const scroller = document.querySelector('.preview')!.getBoundingClientRect()
    return [...document.querySelectorAll('.page h2')].find((h) => h.getBoundingClientRect().top >= scroller.top)!
      .textContent
  })
  expect(previewTop).toBe(editorTop)
})
