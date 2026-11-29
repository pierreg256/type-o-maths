import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'tom-e2e-'))
  app = await electron.launch({
    args: ['.'],
    env: { ...process.env, TOM_USER_DATA: join(workDir, 'profile'), TOM_NO_OPEN: '1' }
  })
  page = await app.firstWindow()
  await page.emulateMedia({ colorScheme: null })
  await page.waitForSelector('.tom-doc .katex')
  // Start from an empty document.
  await page.click('.cm-content')
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.press('Backspace')
  await expect(page.locator('.tom-doc .katex')).toHaveCount(0)
})

test.afterEach(async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
  await app.close()
})

async function clickMenu(id: string): Promise<void> {
  await app.evaluate(({ Menu }, itemId) => Menu.getApplicationMenu()!.getMenuItemById(itemId)!.click(), id)
}

// The editor's text, read from CodeMirror itself (innerText doubles empty lines).
const source = () =>
  page.evaluate(() => {
    type Tile = { root: { view: { state: { doc: { toString(): string } } } } }
    const content = document.querySelector('.cm-content') as unknown as { cmTile: Tile }
    return content.cmTile.root.view.state.doc.toString()
  })
const completion = () => page.locator('.cm-tooltip-autocomplete')

/**
 * Accepts the suggestion with Enter. CodeMirror ignores Enter for 75 ms after the list
 * opens (so that a fast typist does not accept by accident): wait past that delay.
 */
async function acceptSuggestion(expected: string): Promise<void> {
  await expect(completion()).toContainText(expected)
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
}

test('completes a LaTeX command and moves between its fields with Tab', async () => {
  await page.keyboard.type('$\\fra')
  await expect(page.locator('.cm-completionInfo .katex')).toBeVisible()
  await acceptSuggestion('\\frac')
  await page.keyboard.type('1')
  await page.keyboard.press('Tab')
  await page.keyboard.type('2')
  await page.keyboard.press('Tab')
  await page.keyboard.type('$')
  await expect.poll(source).toBe('$\\frac{1}{2}$')
  await expect(page.locator('.tom-doc .katex .mfrac')).toHaveCount(1)
})

test('wraps a command typed in plain text between dollars', async () => {
  await page.keyboard.type('Force \\vec')
  await acceptSuggestion('\\vec')
  await page.keyboard.type('F')
  await expect.poll(source).toBe('Force $\\vec{F}$')
  await expect(page.locator('.tom-doc .katex')).toHaveCount(1)
})

test('inserts a numbered equation and references it', async () => {
  await clickMenu('insert-numbered-equation')
  await expect.poll(source).toBe('$$\nformula\n$$ {#eq:label}\n')
  await page.keyboard.type('F = m a')
  await page.keyboard.press('Tab')
  await page.keyboard.type('newton')
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('\nSee @eq:')
  await acceptSuggestion('@eq:newton')
  await page.keyboard.type('.')
  await expect.poll(source).toBe('$$\nF = m a\n$$ {#eq:newton}\n\nSee @eq:newton.')
  await expect(page.locator('.tom-doc .katex-tag')).toHaveText('(1)')
  await expect(page.locator('.tom-doc a.eq-ref')).toHaveText('(1)')
})

test('inserts symbols from the palette', async () => {
  await page.keyboard.type('Angle ')
  await clickMenu('toggle-symbols')
  await page.locator('.symbols-tabs button', { hasText: 'Greek' }).click()
  await page.getByRole('button', { name: 'alpha (\\alpha)', exact: true }).click()
  await expect.poll(source).toBe('Angle $\\alpha$')
  await page.screenshot({ path: 'test-results/symbols.png' }).catch(() => undefined) // visual check only

  // The cursor stays inside the dollars: the next symbol joins the same formula, and the
  // selection goes into the first field.
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowLeft')
  await page.locator('.symbols-tabs button', { hasText: 'Vectors' }).click()
  await page.getByRole('button', { name: 'vector (arrow) (\\vec)' }).click()
  await expect.poll(source).toBe('Angle $\\vec{\\alpha}$')
})

test('renders physics notation with the decimal comma', async () => {
  await page.keyboard.insertText('$g = \\SI{9.81}{m.s^-2}$ and $\\dv{x}{t}$')
  await expect(page.locator('.tom-doc .katex')).toHaveCount(2)
  await expect(page.locator('.tom-doc')).toContainText('9,81')
  await expect(page.locator('.tom-doc .math-error')).toHaveCount(0)
})

test('inserts inline and display maths around the selection', async () => {
  await page.keyboard.type('x^2')
  await page.keyboard.press('ControlOrMeta+A')
  await clickMenu('insert-inline-math')
  await expect.poll(source).toBe('$x^2$')
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' then')
  await clickMenu('insert-display-math')
  // Menu commands reach the page asynchronously: wait for the block before typing in it.
  await expect.poll(source).toBe('$x^2$ then\n\n$$\n\n$$\n')
  await page.keyboard.type('y = 2')
  await expect.poll(source).toBe('$x^2$ then\n\n$$\ny = 2\n$$\n')
  await expect(page.locator('.tom-doc .katex-display')).toHaveCount(1)
})
