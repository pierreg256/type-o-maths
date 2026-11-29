import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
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
  // Playwright forces a light colour scheme by default; let the app follow nativeTheme.
  await page.emulateMedia({ colorScheme: null })
  await page.waitForSelector('.tom-doc .katex')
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
  await expect(page.locator('.tom-title')).toHaveText('Welcome to Type-o-maths')
  await expect(page.locator('.statusbar .errors')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/welcome.png' }).catch(() => undefined) // visual check only
})

test('updates the preview immediately while typing', async () => {
  await replaceSource('# Title\n\n')
  await page.keyboard.type('$F = ma$')
  await expect(page.locator('.tom-doc .katex')).toHaveCount(1, { timeout: 500 })

  // Latency between a keystroke and the preview update.
  await page.evaluate(() => {
    const w = window as unknown as { keyAt: number; latency: number }
    w.latency = -1
    window.addEventListener('keydown', () => (w.keyAt = performance.now()), { capture: true, once: true })
    new MutationObserver((_m, obs) => {
      obs.disconnect()
      w.latency = performance.now() - w.keyAt
    }).observe(document.querySelector('.tom-doc')!, { subtree: true, childList: true, characterData: true })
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
  await expect(page.locator('.tom-doc .katex')).toHaveCount(2)
  expect(Date.now() - t0).toBeLessThan(2000)
})

test('keeps rendering after a LaTeX error', async () => {
  await replaceSource('Broken $\\frac{1}{$ and **still bold**')
  // Wait for the new render (the welcome document also has one error and two bold words).
  await expect(page.locator('.tom-doc strong')).toHaveCount(1)
  await expect(page.locator('.tom-doc strong')).toHaveText('still bold')
  await expect(page.locator('.tom-doc .math-error')).toHaveCount(1)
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
    .toBe('rgb(34, 32, 44)')
  // The text cursor is light on the dark editor (it used to stay black, hence invisible).
  await page.click('.cm-content')
  await expect
    .poll(() => page.locator('.cm-cursor').first().evaluate((el) => getComputedStyle(el).borderLeftColor))
    .toBe('rgb(240, 237, 247)')
  // The page itself stays black on white.
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.sheet')!).backgroundColor)).toBe(
    'rgb(255, 255, 255)'
  )
  await page.screenshot({ path: 'test-results/welcome-dark.png' }).catch(() => undefined) // visual check only
})

test('scrolls the preview along with the editor', async () => {
  const sections = Array.from({ length: 40 }, (_, i) => `## Section ${i}\n\nText with $x_{${i}}$.\n`)
  await replaceSource(sections.join('\n'))
  await expect(page.locator('.tom-doc h2')).toHaveCount(40)
  await page.locator('.cm-scroller').evaluate((el) => (el.scrollTop = el.scrollHeight / 2))
  await expect.poll(() => page.locator('.preview').evaluate((el) => el.scrollTop)).toBeGreaterThan(200)

  // The heading at the top of the editor is the one at the top of the preview.
  const topHeadings = () =>
    page.evaluate(() => {
      const editor = document.querySelector('.cm-scroller')!.getBoundingClientRect()
      const editorTop = [...document.querySelectorAll('.cm-line')]
        .filter((l) => l.getBoundingClientRect().top >= editor.top)
        .find((l) => l.textContent!.startsWith('## Section'))!
        .textContent!.replace('## ', '')
      const preview = document.querySelector('.preview')!.getBoundingClientRect()
      const previewTop = [...document.querySelectorAll('.tom-doc h2')].find(
        (h) => h.getBoundingClientRect().top >= preview.top
      )!.textContent
      return previewTop === editorTop ? 'aligned' : `${editorTop} vs ${previewTop}`
    })
  await expect.poll(topHeadings).toBe('aligned')
})

async function pdfText(file: string): Promise<{ pages: string[]; outline: string[]; sizeMm: number[] }> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)) }).promise
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent()
    pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' ').replace(/\s+/g, ' '))
  }
  type Entry = { title: string; items: Entry[] }
  const flatten = (entries: Entry[]): string[] => entries.flatMap((e) => [e.title, ...flatten(e.items ?? [])])
  const outline = flatten(((await doc.getOutline()) ?? []) as Entry[])
  const [, , width, height] = (await doc.getPage(1)).view
  const sizeMm = [width, height].map((pt) => Math.round((pt * 25.4) / 72))
  return { pages, outline, sizeMm }
}

test('exports a PDF with title block, header, footer and library settings', async () => {
  const chapter = join(workDir, 'Library', 'Mechanics')
  mkdirSync(chapter, { recursive: true })
  writeFileSync(
    join(workDir, 'Library', 'typeomaths.yaml'),
    'author: Léa\nclass: MPSI 2\nheader:\n  left: "{author} — {class}"\n  right: "{date}"\n'
  )
  const exercise = join(chapter, 'free-fall.md')
  const filler = Array.from({ length: 30 }, (_, i) => `## Question ${i + 1}\n\nShow that $z(t) = \\frac{1}{2} g t^2$.\n`)
  writeFileSync(exercise, `---\ntitle: Free fall\ndate: 2026-11-29\n---\n\n${filler.join('\n')}`)

  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [filePath] })) as typeof dialog.showOpenDialog
  }, exercise)
  await clickMenu('file-open')
  await expect(page.locator('.tom-title')).toHaveText('Free fall')
  // The preview is paginated: one sheet per page, each with its header and footer.
  await expect(page.locator('.sheet')).toHaveCount(3)
  await expect(page.locator('.tom-running-header')).toHaveCount(3)
  await expect(page.locator('.tom-running-header').first()).toContainText('Léa — MPSI 2')
  await expect(page.locator('.tom-running-header').first()).toContainText('29 novembre 2026')
  await expect(page.locator('.tom-running-footer')).toHaveText(['1 / 3', '2 / 3', '3 / 3'])
  await page.screenshot({ path: 'test-results/sheet.png' }).catch(() => undefined) // visual check only

  const pdf = join(chapter, 'free-fall.pdf')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog
  }, pdf)
  await page.click('button.export')
  await expect(page.locator('button.export')).toHaveText('Export PDF', { timeout: 20_000 })
  expect(existsSync(pdf)).toBe(true)

  const { pages, outline, sizeMm } = await pdfText(pdf)
  expect(sizeMm).toEqual([210, 297])
  expect(pages.length).toBeGreaterThan(1)
  expect(pages[0]).toContain('Free fall')
  expect(pages[0]).toContain('Léa — MPSI 2')
  expect(pages[0]).toContain('29 novembre 2026')
  pages.forEach((text, i) => expect(text).toContain(`${i + 1} / ${pages.length}`))
  expect(outline).toContain('Question 1')
  // The on-screen estimate matches the real page count.
  await expect(page.locator('.sheet')).toHaveCount(pages.length)

  // Same page breaks on screen and in the PDF: each question is on the same page number.
  const previewPages = await page.evaluate(() => {
    const sheets = [...document.querySelectorAll<HTMLElement>('.sheet')].map((s) => s.getBoundingClientRect())
    return [...document.querySelectorAll('.tom-doc h2')].map((h) => {
      const top = h.getBoundingClientRect().top
      return [h.textContent, sheets.findIndex((s) => top >= s.top && top < s.bottom) + 1] as const
    })
  })
  const pdfPages = previewPages.map(([title]) => [title, pages.findIndex((text) => text.includes(`${title} Show`)) + 1] as const)
  expect(previewPages).toEqual(pdfPages)
})

test('exports the paper size chosen in the front matter', async () => {
  const exercise = join(workDir, 'letter.md')
  writeFileSync(exercise, '---\ntitle: Paper\npaper: Letter landscape\n---\n\nText.\n')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [filePath] })) as typeof dialog.showOpenDialog
  }, exercise)
  await clickMenu('file-open')
  await expect(page.locator('.tom-title')).toHaveText('Paper')
  // The on-screen sheet follows the format: 279.4 mm wide at 96 dpi (before zoom).
  const sheetWidth = await page.locator('.sheet').evaluate((el) => getComputedStyle(el).width)
  expect(Math.round(parseFloat(sheetWidth))).toBe(Math.round((279.4 * 96) / 25.4))

  const pdf = join(workDir, 'letter.pdf')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog
  }, pdf)
  await page.click('button.export')
  await expect.poll(() => existsSync(pdf), { timeout: 20_000 }).toBe(true)
  await expect.poll(async () => (await pdfText(pdf)).sizeMm, { timeout: 5_000 }).toEqual([279, 216])
})

test('reviews a malformed equation before PDF export', async () => {
  await replaceSource('Before the formula.\n\nBroken $\\frac{1}{$')
  await expect(page.locator('.statusbar .errors')).toHaveText('1 formula error')
  await page.locator('button.export').click()
  await page.getByRole('button', { name: 'Review errors' }).click()
  await expect(page.locator('.cm-content')).toBeFocused()
  expect(await page.evaluate(() => window.getSelection()?.toString())).toContain('Broken')
})

test('starts a new page with \\newpage, on screen and in the PDF', async () => {
  await replaceSource('# Exercise 1\n\nText.\n\n\\newpage\n\n# Exercise 2\n\nMore text.\n')
  await expect(page.locator('.sheet')).toHaveCount(2)
  await expect(page.locator('.tom-running-footer')).toHaveText(['1 / 2', '2 / 2'])
  const onSecondSheet = await page.evaluate(() => {
    const second = document.querySelectorAll('.sheet')[1].getBoundingClientRect()
    const heading = [...document.querySelectorAll('.tom-doc h1')][1].getBoundingClientRect()
    return heading.top >= second.top && heading.bottom <= second.bottom
  })
  expect(onSecondSheet).toBe(true)
  await page.locator('.preview').evaluate((el) => (el.scrollTop = 600))
  await page.screenshot({ path: 'test-results/pages.png' }).catch(() => undefined) // visual check only

  const pdf = join(workDir, 'two-pages.pdf')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog
  }, pdf)
  await clickMenu('file-export-pdf')
  await expect.poll(() => existsSync(pdf), { timeout: 20_000 }).toBe(true)
  const { pages } = await pdfText(pdf)
  expect(pages).toHaveLength(2)
  expect(pages[1]).toContain('Exercise 2')
})

test('shows a dark text cursor in light mode', async () => {
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu()!.getMenuItemById('appearance-light')!.click())
  await page.click('.cm-content')
  await expect
    .poll(() => page.locator('.cm-cursor').first().evaluate((el) => getComputedStyle(el).borderLeftColor))
    .toBe('rgb(37, 35, 51)')
})
