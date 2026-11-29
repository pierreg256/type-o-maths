import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let app: ElectronApplication
let page: Page
let workDir: string

test.beforeEach(async () => {
  workDir = mkdtempSync(join(tmpdir(), 'tom-e2e-'))
  app = await electron.launch({
    args: ['.'],
    env: { ...process.env, TOM_USER_DATA: join(workDir, 'profile'), TOM_NO_OPEN: '1' }
  })
  page = await app.firstWindow()
  await page.emulateMedia({ colorScheme: null })
  await page.waitForSelector('.tom-doc .katex')
})

test.afterEach(async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
  await app.close()
})

async function clickMenu(id: string): Promise<void> {
  await app.evaluate(({ Menu }, itemId) => Menu.getApplicationMenu()!.getMenuItemById(itemId)!.click(), id)
}

const view = () =>
  page.evaluate(() => {
    type View = { state: { doc: { toString(): string }; selection: { main: { head: number } } } }
    const v = (document.querySelector('.cm-content') as unknown as { cmTile: { root: { view: View } } }).cmTile.root.view
    const text = v.state.doc.toString()
    const head = v.state.selection.main.head
    return { text, before: text.slice(Math.max(0, head - 6), head), after: text.slice(head, head + 6) }
  })

async function openExercise(content: string): Promise<string> {
  const file = join(workDir, 'Exercise.md')
  writeFileSync(file, content)
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [filePath] })) as typeof dialog.showOpenDialog
  }, file)
  await clickMenu('file-open')
  await expect(page.locator('.statusbar .file')).toHaveText('Exercise.md')
  return file
}

const MESSY = '## Free fall\n$$\n\\begin{aligned}\nv(t)&=v_0-g t\\\\\nz(t)&= z_0+v_0 t\n\\end{aligned}\n$$ {#eq:motion}\nThen $E=mc^2$ here.\n'
const TIDY =
  '## Free fall\n\n$$\n  \\begin{aligned}\n    v(t) &= v_0 - g t \\\\\n    z(t) &= z_0 + v_0 t\n  \\end{aligned}\n$$ {#eq:motion}\n\nThen $E = mc^2$ here.\n'

test('⌘S tidies the source, keeps the cursor on its text, and one Undo restores it', async () => {
  const file = await openExercise(MESSY)
  // Put the cursor right after "here" on the last line.
  await page.click('.cm-content')
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await clickMenu('file-save')
  await expect.poll(async () => (await view()).text).toBe(TIDY)
  expect(await view()).toMatchObject({ before: '$ here', after: '.\n' })
  await expect.poll(() => readFileSync(file, 'utf8')).toBe(TIDY)
  // The preview shows the same equation number and no error.
  await expect(page.locator('.tom-doc .katex-tag')).toHaveText('(1)')

  await page.keyboard.press('ControlOrMeta+Z')
  await expect.poll(async () => (await view()).text).toBe(MESSY)
})

test('autosave never reformats while typing', async () => {
  const file = await openExercise('Start\n')
  await page.click('.cm-content')
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('$a=b$')
  await expect(page.locator('.status')).toHaveText('Saved', { timeout: 4000 })
  expect(readFileSync(file, 'utf8')).toBe('Start\n$a=b$')
  expect((await view()).text).toBe('Start\n$a=b$')
})

test('format: manual saves as typed; Format Document still tidies', async () => {
  const file = await openExercise('---\nformat: manual\n---\n$a=b$\n')
  await page.click('.cm-content')
  await clickMenu('file-save')
  await page.waitForTimeout(300)
  expect(readFileSync(file, 'utf8')).toBe('---\nformat: manual\n---\n$a=b$\n')
  await clickMenu('edit-format')
  await expect.poll(async () => (await view()).text).toBe('---\nformat: manual\n---\n$a = b$\n')
})
