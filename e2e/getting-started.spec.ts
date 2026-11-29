import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let app: ElectronApplication
let page: Page
let documents: string

test.beforeEach(async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'tom-e2e-'))
  documents = join(workDir, 'Documents')
  mkdirSync(documents)
  app = await electron.launch({
    args: ['.'],
    env: { ...process.env, TOM_USER_DATA: join(workDir, 'profile'), TOM_NO_OPEN: '1' }
  })
  page = await app.firstWindow()
  await page.emulateMedia({ colorScheme: null })
  await page.waitForSelector('.tom-doc .katex')
  // Keep the test away from the real Documents folder.
  await app.evaluate(({ app }, folder) => app.setPath('documents', folder), documents)
})

test.afterEach(async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
  await app.close()
})

const library = () => join(documents, 'Type-o-maths Getting Started')

test('copies the example library to Documents and opens its first page', async () => {
  await page.getByRole('button', { name: 'Open the Getting Started library' }).click()
  await expect(page.locator('.library-name')).toHaveText('Type-o-maths Getting Started')
  await expect(page.locator('.tom-title')).toHaveText('Start here')
  await expect(page.locator('.statusbar .file')).toHaveText('Start here.md')
  await expect(page.locator('.library .row.folder')).toHaveCount(4)
  expect(existsSync(join(library(), '3 - Figures', 'images', 'inclined-plane.svg'))).toBe(true)
  // Settings from the library's typeomaths.yaml apply.
  await expect(page.locator('.tom-running-header')).toContainText('Your Name — MPSI 2')

  // A sample exercise opens with its graph, numbered equations and no errors.
  await page.locator('.library .row', { hasText: '4 - Sample exercises' }).click()
  await page.locator('.library .row', { hasText: 'Charging a capacitor' }).click()
  await expect(page.locator('.tom-title')).toHaveText('Charging a capacitor')
  await expect(page.locator('.tom-doc figure.graph')).toHaveCount(1)
  await expect(page.locator('.tom-doc .katex-tag')).toHaveText('(1)')
  await expect(page.locator('.statusbar .errors')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/getting-started.png' }).catch(() => undefined) // visual check only

  // The figure page shows its image.
  await page.locator('.library .row', { hasText: '3 - Figures' }).click()
  await page.locator('.library .row', { hasText: 'Images' }).click()
  await expect
    .poll(() => page.locator('.tom-doc figure img').evaluate((img: HTMLImageElement) => img.naturalWidth > 0))
    .toBe(true)
})

test('reopens an existing copy without overwriting the student\'s changes', async () => {
  mkdirSync(library())
  writeFileSync(join(library(), 'Start here.md'), '---\ntitle: My own notes\n---\n')
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu()!.getMenuItemById('help-getting-started')!.click())
  await expect(page.locator('.tom-title')).toHaveText('My own notes')
  expect(readFileSync(join(library(), 'Start here.md'), 'utf8')).toContain('My own notes')
})

test('asks before replacing the current library', async () => {
  const mine = join(documents, 'Physics')
  mkdirSync(mine)
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [folder] })) as typeof dialog.showOpenDialog
    dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as typeof dialog.showMessageBox
  }, mine)
  await page.getByRole('button', { name: 'Choose Library Folder…' }).click()
  await expect(page.locator('.library-name')).toHaveText('Physics')
  // Cancel: the student's library stays.
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu()!.getMenuItemById('help-getting-started')!.click())
  await page.waitForTimeout(500)
  await expect(page.locator('.library-name')).toHaveText('Physics')
  expect(existsSync(library())).toBe(false)
})
