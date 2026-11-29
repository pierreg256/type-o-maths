import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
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

test('draws the welcome graph with its curve, points, labels and legend', async () => {
  const graph = page.locator('.tom-doc figure.graph')
  await expect(graph).toHaveCount(1)
  await expect(graph.locator('path[d^="M"]')).toHaveCount(1)
  await expect(graph.locator('circle[r="5.5"]')).toHaveCount(4)
  await expect(graph.locator('.g-xlabel')).toHaveText('t (s)')
  await expect(graph.locator('.g-legend-item')).toHaveCount(2)
  await expect(graph.locator('.g-ylabel .katex')).toHaveCount(1)
  await graph.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/graph.png' }).catch(() => undefined) // visual check only
})

test('inserts a graph template and redraws while typing', async () => {
  await page.click('.cm-content')
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.press('Backspace')
  await clickMenu('insert-graph')
  const graph = page.locator('.tom-doc figure.graph')
  await expect(graph).toHaveCount(1)
  await expect(graph.locator('.g-xlabel')).toHaveText('t (s)')

  // Tab moves through the end of the range and the y label to the function.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.type('sin(t)')
  await expect(page.locator('.tom-doc .graph-error')).toHaveCount(0)
  const path = await graph.locator('path[d^="M"]').getAttribute('d')
  // A sine wave goes up then down: the drawn y coordinate is not monotonic.
  const ys = [...path!.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]))
  expect(Math.min(...ys)).toBeLessThan(ys[0])
  expect(ys[ys.length - 1]).toBeGreaterThan(Math.min(...ys))

  // A mistake shows where it is, and the status bar counts it.
  await page.keyboard.type(' +')
  await expect(page.locator('.tom-doc .graph-error')).toContainText('graph, line 3')
  await expect(page.locator('.statusbar .errors')).toHaveText('1 formula error')
})

test('exports the graph into the PDF as vector drawing with its text', async () => {
  const pdf = join(workDir, 'welcome.pdf')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog
  }, pdf)
  await clickMenu('file-export-pdf')
  await expect.poll(() => existsSync(pdf), { timeout: 20_000 }).toBe(true)
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)) }).promise
  let text = ''
  let paths = 0
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i)
    text += (await p.getTextContent()).items.map((item) => ('str' in item ? item.str : '')).join(' ')
    paths += (await p.getOperatorList()).fnArray.filter((fn) => fn === pdfjs.OPS.constructPath).length
  }
  expect(text).toContain('t (s)')
  expect(text).toContain('measures')
  expect(paths).toBeGreaterThan(10)
})
