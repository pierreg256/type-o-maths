import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let app: ElectronApplication
let page: Page
let workDir: string
let root: string

const CHAPTERS = ['Mechanics', 'Optics', 'Thermodynamics', 'Electricity', 'Waves', 'Chemistry']

test.beforeEach(async () => {
  workDir = mkdtempSync(join(tmpdir(), 'tom-e2e-'))
  root = join(workDir, 'Physics')
  // 6 chapters × 9 exercises, the size the plan asks to handle comfortably.
  for (const chapter of CHAPTERS) {
    mkdirSync(join(root, chapter), { recursive: true })
    for (let i = 1; i <= 9; i++) {
      writeFileSync(join(root, chapter, `Exercise ${i}.md`), `---\ntitle: ${chapter} ${i}\n---\n\nText of ${chapter} ${i}.\n`)
    }
  }
  writeFileSync(join(root, 'Mechanics', 'Exercise 9.md'), '---\ntitle: Simple pendulum\n---\n\nSmall oscillations.\n')

  app = await electron.launch({
    args: ['.'],
    env: { ...process.env, TOM_USER_DATA: join(workDir, 'profile'), TOM_NO_OPEN: '1' }
  })
  page = await app.firstWindow()
  await page.emulateMedia({ colorScheme: null })
  await page.waitForSelector('.tom-doc .katex')

  // Choose the library folder from the empty sidebar.
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [folder] })) as typeof dialog.showOpenDialog
  }, root)
  await page.getByRole('button', { name: 'Choose Library Folder…' }).click()
  await expect(page.locator('.library .row.folder')).toHaveCount(6)
})

test.afterEach(async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
  await app.close()
})

async function clickMenu(id: string): Promise<void> {
  await app.evaluate(({ Menu }, itemId) => Menu.getApplicationMenu()!.getMenuItemById(itemId)!.click(), id)
}

const row = (name: string) => page.locator('.library .row', { has: page.locator('.label', { hasText: new RegExp(`^${name}$`) }) })

test('opens exercises from the chapter tree', async () => {
  await expect(page.locator('.library-name')).toHaveText('Physics')
  await row('Mechanics').click()
  await expect(page.locator('.library .row.file')).toHaveCount(9)
  await row('Simple pendulum').click()
  await expect(page.locator('.tom-title')).toHaveText('Simple pendulum')
  await expect(page.locator('.statusbar .file')).toHaveText('Exercise 9.md')
  await expect(row('Simple pendulum')).toHaveClass(/active/)
  await page.screenshot({ path: 'test-results/library.png' }).catch(() => undefined) // visual check only

  // Edits are saved automatically into the library.
  await page.click('.cm-content')
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('More.')
  await expect(page.locator('.status')).toHaveText('Saved', { timeout: 4000 })
  expect(readFileSync(join(root, 'Mechanics', 'Exercise 9.md'), 'utf8')).toContain('Small oscillations.\nMore.')
})

test('creates an exercise and a chapter', async () => {
  await page.getByRole('button', { name: 'New chapter' }).click()
  await page.keyboard.type('Relativity')
  await page.keyboard.press('Enter')
  await expect(row('Relativity')).toBeVisible()
  expect(existsSync(join(root, 'Relativity'))).toBe(true)

  await row('Optics').click()
  await row('Optics 1').first().click()
  await page.getByRole('button', { name: 'New exercise' }).click()
  await page.keyboard.type('Exercise 1')
  await page.keyboard.press('Enter')
  await expect(page.locator('.library .row-error')).toHaveText('"Exercise 1" already exists here.')
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type('Mirrors')
  await page.keyboard.press('Enter')
  await expect(page.locator('.tom-title')).toHaveText('Mirrors')
  expect(existsSync(join(root, 'Optics', 'Mirrors.md'))).toBe(true)
  await expect(row('Mirrors')).toHaveClass(/active/)
})

test('renames the open exercise with F2', async () => {
  await row('Waves').click()
  await row('Waves 3').click()
  await row('Waves 3').press('F2')
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type('Doppler effect')
  await page.keyboard.press('Enter')
  await expect(row('Waves 3')).toBeVisible()
  expect(existsSync(join(root, 'Waves', 'Doppler effect.md'))).toBe(true)
  expect(existsSync(join(root, 'Waves', 'Exercise 3.md'))).toBe(false)
  await expect(page.locator('.statusbar .file')).toHaveText('Doppler effect.md')
})

test('moves an exercise to another chapter by drag and drop', async () => {
  await row('Chemistry').click()
  await row('Chemistry 2').click()
  await row('Chemistry 2').dragTo(row('Optics'))
  // Optics already has an "Exercise 2": the move is refused with an explanation.
  await expect(page.locator('.library-message')).toContainText('already exists in Optics')
  expect(existsSync(join(root, 'Chemistry', 'Exercise 2.md'))).toBe(true)

  await page.keyboard.press('Escape')
  await row('Chemistry 2').press('F2')
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type('Titration')
  await page.keyboard.press('Enter')
  await expect(row('Chemistry 2')).toHaveAttribute('title', 'Chemistry 2 — Titration')
  await expect(row('Chemistry 2')).toHaveAttribute('draggable', 'true')
  await row('Chemistry 2').dragTo(row('Optics'))
  await expect.poll(() => existsSync(join(root, 'Optics', 'Titration.md'))).toBe(true)
  // The open exercise follows its file.
  await expect(page.locator('.statusbar .file')).toHaveText('Titration.md')
  await page.click('.cm-content')
  await page.keyboard.type('x')
  await expect(page.locator('.status')).toHaveText('Saved', { timeout: 4000 })
  expect(readFileSync(join(root, 'Optics', 'Titration.md'), 'utf8')).toContain('x')
  expect(existsSync(join(root, 'Chemistry', 'Titration.md'))).toBe(false)
})

test('moves an exercise to the Trash after confirmation', async () => {
  const trash = join(workDir, 'trash')
  mkdirSync(trash)
  await app.evaluate(({ dialog, shell }, trashFolder) => {
    dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as typeof dialog.showMessageBox
    // Use a test folder instead of the real Trash.
    shell.trashItem = async (path: string) => {
      const { renameSync } = process.getBuiltinModule('node:fs')
      const { basename, join: joinPath } = process.getBuiltinModule('node:path')
      renameSync(path, joinPath(trashFolder, basename(path)))
    }
  }, trash)
  await row('Thermodynamics').click()
  await row('Thermodynamics 4').click()
  await expect(page.locator('.tom-title')).toHaveText('Thermodynamics 4')
  const target = join(root, 'Thermodynamics', 'Exercise 4.md')
  const trashed = await page.evaluate(
    (path) => (window as unknown as { api: { trashEntry(p: string): Promise<boolean> } }).api.trashEntry(path),
    target
  )
  expect(trashed).toBe(true)
  expect(existsSync(join(trash, 'Exercise 4.md'))).toBe(true)
  await expect(page.locator('.library .row.file')).toHaveCount(8)
  // The trashed exercise was open: the editor now shows a blank document.
  await expect(page.locator('.statusbar .file')).toHaveText('Untitled')
})

test('finds an exercise by content with ⌘P', async () => {
  await clickMenu('file-quick-open')
  // The menu command arrives asynchronously: type once the search box has the focus.
  await expect(page.locator('.quick input')).toBeFocused()
  await page.keyboard.type('oscillations')
  // Results update as you type: wait for the final list.
  await expect(page.locator('.quick-name')).toHaveText(['Exercise 9'])
  await expect(page.locator('.quick-chapter')).toHaveText('Mechanics')
  await page.keyboard.press('Enter')
  await expect(page.locator('.quick')).toHaveCount(0)
  await expect(page.locator('.tom-title')).toHaveText('Simple pendulum')
  // The chapter of the opened exercise unfolds in the tree.
  await expect(row('Simple pendulum')).toHaveClass(/active/)
})

test('shows files added by other programs', async () => {
  writeFileSync(join(root, 'Intro.md'), '# Intro')
  await expect(row('Intro')).toBeVisible({ timeout: 3000 })
})

test('hides the sidebar and remembers the library', async () => {
  await clickMenu('toggle-library')
  await expect(page.locator('.library')).toHaveCount(0)
  await clickMenu('toggle-library')
  await expect(page.locator('.library-name')).toHaveText('Physics')
  const settings = JSON.parse(readFileSync(join(workDir, 'profile', 'settings.json'), 'utf8'))
  expect(settings.libraryRoot).toBe(root)
})
