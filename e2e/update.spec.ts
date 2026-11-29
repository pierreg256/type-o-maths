import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// A fake GitHub: the "latest release" API and one installer, served locally.
let server: Server
let origin: string
let release: { version: string; digest: string }
const installer = randomBytes(3 * 1024 * 1024)
const goodDigest = 'sha256:' + createHash('sha256').update(installer).digest('hex')

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const name = `Type-o-maths-${release.version}-mac-arm64.dmg`
    if (req.url === '/latest') {
      res.setHeader('Content-Type', 'application/json')
      res.end(
        JSON.stringify({
          tag_name: `v${release.version}`,
          html_url: `${origin}/page`,
          body: '### Added\n\n- Images in exercises',
          draft: false,
          prerelease: false,
          assets: [{ name, size: installer.length, digest: release.digest, browser_download_url: `${origin}/download/${name}` }]
        })
      )
    } else if (req.url === `/download/${name}`) {
      res.setHeader('Content-Length', String(installer.length))
      res.end(installer)
    } else {
      res.statusCode = 404
      res.end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

test.afterAll(() => server.close())

let app: ElectronApplication
let page: Page
let profile: string

async function launch(): Promise<void> {
  profile = join(mkdtempSync(join(tmpdir(), 'tom-e2e-')), 'profile')
  app = await electron.launch({
    args: ['.'],
    env: {
      ...process.env,
      TOM_USER_DATA: profile,
      TOM_NO_OPEN: '1',
      TOM_UPDATE_FEED: `${origin}/latest`,
      TOM_UPDATE_PLATFORM: 'darwin',
      TOM_UPDATE_ARCH: 'arm64'
    }
  })
  page = await app.firstWindow()
  await page.waitForSelector('.tom-doc .katex')
}

test.afterEach(async () => {
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    await app.close()
  } catch {
    // The install test quits the app itself.
  }
})

test('offers, downloads and checks a newer version', async () => {
  release = { version: '9.9.9', digest: goodDigest }
  await launch()
  const button = page.getByRole('button', { name: 'Update to 9.9.9' })
  await expect(button).toBeVisible({ timeout: 10_000 })
  await button.click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Type-o-maths 9.9.9 is available')
  await expect(dialog).toContainText('Images in exercises')
  await expect(dialog).toContainText(`You have version ${await app.evaluate(({ app }) => app.getVersion())}.`)
  await page.screenshot({ path: 'test-results/update.png' }).catch(() => undefined) // visual check only

  await dialog.getByRole('button', { name: 'Download update' }).click()
  await expect(dialog.getByRole('button', { name: 'Quit and open installer' })).toBeVisible({ timeout: 15_000 })
  await expect(dialog).toContainText('Drag Type-o-maths onto the Applications folder')
  expect(existsSync(join(profile, 'updates', 'Type-o-maths-9.9.9-mac-arm64.dmg'))).toBe(true)

  // A cancellation must leave the downloaded installer ready and the edit intact.
  await dialog.getByRole('button', { name: 'Later' }).click()
  await page.locator('.cm-content').click()
  await page.keyboard.insertText('Unsaved change')
  await page.getByRole('button', { name: 'Update to 9.9.9' }).click()
  await app.evaluate(({ dialog, shell }) => {
    dialog.showMessageBox = async () => ({ response: 2, checkboxChecked: false })
    shell.openPath = async () => 'Installer opened before confirmation'
  })
  const install = dialog.getByRole('button', { name: 'Quit and open installer' })
  await install.click()
  await expect(install).toBeEnabled()
  await expect(dialog.getByRole('alert')).toHaveCount(0)

  await app.evaluate(({ dialog, shell }) => {
    dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    shell.openPath = async () => ''
  })
  const exited = new Promise<void>((resolve) => app.process().once('exit', () => resolve()))
  await dialog.getByRole('button', { name: 'Quit and open installer' }).click()
  await exited
})

test('refuses a damaged download', async () => {
  release = { version: '9.9.9', digest: 'sha256:' + '0'.repeat(64) }
  await launch()
  await page.getByRole('button', { name: 'Update to 9.9.9' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Download update' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('The downloaded file is damaged (checksum mismatch). Try again.')
  await expect(dialog.getByRole('button', { name: 'Try again' })).toBeVisible()
  expect(existsSync(join(profile, 'updates', 'Type-o-maths-9.9.9-mac-arm64.dmg'))).toBe(false)
})

test('stays quiet when up to date, and says so when asked', async () => {
  release = { version: '0.0.1', digest: goodDigest }
  await launch()
  await page.waitForTimeout(1500)
  await expect(page.getByRole('button', { name: /Update to/ })).toHaveCount(0)

  await app.evaluate(({ dialog }) => {
    ;(globalThis as unknown as { messages: string[] }).messages = []
    dialog.showMessageBox = (async (...args: unknown[]) => {
      const options = args[args.length - 1] as { message: string }
      ;(globalThis as unknown as { messages: string[] }).messages.push(options.message)
      return { response: 0, checkboxChecked: false }
    }) as typeof dialog.showMessageBox
  })
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu()!.getMenuItemById('check-updates')!.click())
  await expect
    .poll(() => app.evaluate(() => (globalThis as unknown as { messages: string[] }).messages))
    .toEqual(['Type-o-maths is up to date.'])
})
