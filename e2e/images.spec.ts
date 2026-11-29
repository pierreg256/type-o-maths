import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// A 2×1 PNG (red, blue).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAEElEQVR4nGP4z8DwH4QYGAAt8AX7wDjPCAAAAABJRU5ErkJggg==',
  'base64'
)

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

const source = () =>
  page.evaluate(() => {
    type Tile = { root: { view: { state: { doc: { toString(): string } } } } }
    return (document.querySelector('.cm-content') as unknown as { cmTile: Tile }).cmTile.root.view.state.doc.toString()
  })

/** Opens a saved exercise so images have a folder to go to. */
async function openExercise(content: string): Promise<string> {
  const exercise = join(workDir, 'Mechanics', 'Free fall.md')
  mkdirSync(join(workDir, 'Mechanics'), { recursive: true })
  writeFileSync(exercise, content)
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [filePath] })) as typeof dialog.showOpenDialog
  }, exercise)
  await clickMenu('file-open')
  await expect(page.locator('.statusbar .file')).toHaveText('Free fall.md')
  return exercise
}

/** Pastes or drops an image file into the editor, as the system would. */
async function sendImage(kind: 'paste' | 'drop', name: string): Promise<void> {
  await page.evaluate(
    ({ kind, name, base64 }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
      const data = new DataTransfer()
      data.items.add(new File([bytes], name, { type: 'image/png' }))
      const target = document.querySelector('.cm-content')!
      if (kind === 'paste') {
        target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
      } else {
        const box = target.getBoundingClientRect()
        target.dispatchEvent(
          new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true, clientX: box.left + 5, clientY: box.top + 5 })
        )
      }
    },
    { kind, name, base64: PNG.toString('base64') }
  )
}

const imageLoaded = (index = 0) =>
  page.locator('.tom-doc img').nth(index).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)

test('pastes a screenshot next to the exercise and shows it', async () => {
  await openExercise('---\ntitle: Free fall\n---\n\nSetup:\n')
  await page.click('.cm-content')
  await page.keyboard.press('ControlOrMeta+End')
  await sendImage('paste', 'image.png')

  // On its own paragraph, so that it becomes a figure.
  await expect.poll(source).toBe('---\ntitle: Free fall\n---\n\nSetup:\n\n![](images/free-fall-1.png)\n')
  expect(readFileSync(join(workDir, 'Mechanics', 'images', 'free-fall-1.png'))).toEqual(PNG)
  await expect.poll(() => imageLoaded()).toBe(2)

  // The cursor waits between the brackets: typing gives a caption.
  await page.keyboard.type('Experimental setup')
  await expect(page.locator('.tom-doc figcaption')).toHaveText('Experimental setup')
  await page.screenshot({ path: 'test-results/images.png' }).catch(() => undefined) // visual check only
})

test('keeps the name of a dropped file and sets a width', async () => {
  await openExercise('Text\n')
  await sendImage('drop', 'Circuit RC.png')
  await expect.poll(source).toContain('![](images/circuit-rc.png)')
  await page.keyboard.press('End')
  await page.keyboard.type('{width=30%}')
  await expect(page.locator('.tom-doc img')).toHaveAttribute('style', 'width: 30%')
  await expect.poll(() => imageLoaded()).toBe(2)
})

test('inserts images chosen with Insert → Image…', async () => {
  await openExercise('# Optics\n')
  const picked = join(workDir, 'Downloads')
  mkdirSync(picked)
  writeFileSync(join(picked, 'lens.png'), PNG)
  await app.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [file] })) as typeof dialog.showOpenDialog
  }, join(picked, 'lens.png'))
  await page.click('.cm-content')
  await page.keyboard.press('ControlOrMeta+End')
  await clickMenu('insert-image')
  await expect.poll(source).toBe('# Optics\n\n![](images/lens.png)\n')
  expect(readdirSync(join(workDir, 'Mechanics', 'images'))).toEqual(['lens.png'])
})

test('asks to save an untitled exercise before pasting an image', async () => {
  await page.click('.cm-content')
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText('Untitled with image\n')
  const target = join(workDir, 'Untitled image.md')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog
  }, target)
  await sendImage('paste', 'image.png')
  await expect.poll(() => existsSync(join(workDir, 'images', 'untitled-image-1.png'))).toBe(true)
  await expect.poll(source).toContain('![](images/untitled-image-1.png)')
})

test('puts the images into the PDF', async () => {
  mkdirSync(join(workDir, 'Mechanics', 'images'), { recursive: true })
  writeFileSync(join(workDir, 'Mechanics', 'images', 'setup.png'), PNG)
  const exercise = await openExercise('---\ntitle: Figure\n---\n\n![Setup](images/setup.png){width=50%}\n')
  await expect.poll(() => imageLoaded()).toBe(2)

  const pdf = exercise.replace(/\.md$/, '.pdf')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog
  }, pdf)
  await clickMenu('file-export-pdf')
  await expect.poll(() => existsSync(pdf), { timeout: 20_000 }).toBe(true)
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)) }).promise
  const operators = await (await doc.getPage(1)).getOperatorList()
  expect(operators.fnArray).toContain(pdfjs.OPS.paintImageXObject)
  const text = (await (await doc.getPage(1)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ')
  expect(text).toContain('Setup')
})

test('serves only images of the library or of opened exercises', async () => {
  await openExercise('x')
  const outside = join(mkdtempSync(join(tmpdir(), 'tom-outside-')), 'secret.png')
  writeFileSync(outside, PNG)
  // Loads the URL as the preview would (an <img>): true if the app served it.
  const loads = (path: string) =>
    page.evaluate(
      (p) =>
        new Promise<boolean>((resolve) => {
          const img = new Image()
          img.onload = () => resolve(true)
          img.onerror = () => resolve(false)
          img.src = 'tom-asset://file/' + encodeURIComponent(p)
        }),
      path
    )
  expect(await loads(outside)).toBe(false)
  expect(await loads(join(workDir, 'Mechanics', 'Free fall.md'))).toBe(false)
  mkdirSync(join(workDir, 'Mechanics', 'images'))
  writeFileSync(join(workDir, 'Mechanics', 'images', 'ok.png'), PNG)
  expect(await loads(join(workDir, 'Mechanics', 'images', 'ok.png'))).toBe(true)
})
