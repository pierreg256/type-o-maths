/**
 * Update check: asks GitHub for the latest release, offers it in the app, downloads the
 * installer for this computer, checks its SHA-256, and runs it after the app quits.
 * The installers are not code-signed, so on macOS the .dmg is opened for the student to
 * drag the app into Applications; on Windows the installer runs by itself.
 */
import { app, BrowserWindow, dialog, ipcMain, net, shell } from 'electron'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdir, open, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { UpdateInfo } from '@shared/api'
import { isNewer, parseRelease, selectAsset, type Release, type ReleaseAsset } from './updateLogic'

const FEED = 'https://api.github.com/repos/pierreg256/type-o-maths/releases/latest'
const FIRST_CHECK_DELAY_MS = 5_000
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

/** Tests point the check at a local server (and pretend to be a given platform). */
const testFeed = process.env.TOM_UPDATE_FEED
const feedUrl = testFeed ?? FEED
const platform = (testFeed && process.env.TOM_UPDATE_PLATFORM) || process.platform
const arch = (testFeed && process.env.TOM_UPDATE_ARCH) || process.arch
const allowedDownloads = testFeed
  ? new RegExp('^' + new URL(testFeed).origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/')
  : undefined

let getWindow: () => BrowserWindow | null = () => null
let release: Release | null = null
let asset: ReleaseAsset | null = null
let downloadedPath: string | null = null
let downloading = false
let installOnQuit: (() => void) | null = null

function info(): UpdateInfo | null {
  if (!release) return null
  return {
    version: release.version,
    currentVersion: app.getVersion(),
    notes: release.notes,
    canInstall: asset !== null,
    platform: platform === 'darwin' ? 'mac' : platform === 'win32' ? 'windows' : 'other',
    downloaded: downloadedPath !== null
  }
}

async function fetchLatest(): Promise<Release | null> {
  const response = await net.fetch(feedUrl, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Type-o-maths-updater' },
    cache: 'no-store'
  })
  if (!response.ok) throw new Error(`The update server answered ${response.status}.`)
  return parseRelease(await response.json())
}

/** Checks for a newer version. `manual` shows a message when there is none (menu command). */
async function check(manual: boolean): Promise<void> {
  try {
    const latest = await fetchLatest()
    if (latest && isNewer(latest.version, app.getVersion())) {
      if (release?.version !== latest.version) {
        release = latest
        asset = selectAsset(latest, platform, arch, allowedDownloads)
        downloadedPath = null
      }
      getWindow()?.webContents.send('update:available', info())
    } else if (manual) {
      await message('info', 'Type-o-maths is up to date.', `You have the latest version, ${app.getVersion()}.`)
    }
  } catch (err) {
    console.error('Update check failed', err)
    if (manual) {
      await message('warning', 'Could not check for updates.', 'Check the internet connection and try again later.')
    }
  }
}

async function message(type: 'info' | 'warning', text: string, detail: string): Promise<void> {
  const win = getWindow()
  const options = { type, message: text, detail, buttons: ['OK'] }
  if (win) await dialog.showMessageBox(win, options)
  else await dialog.showMessageBox(options)
}

/** Downloads the installer next to the settings, checking its size and SHA-256. */
async function download(): Promise<void> {
  if (!release || !asset) throw new Error('No installer is available for this computer.')
  if (downloadedPath || downloading) return
  downloading = true
  const folder = join(app.getPath('userData'), 'updates')
  const target = join(folder, asset.name)
  const partial = `${target}.part`
  try {
    await rm(folder, { recursive: true, force: true })
    await mkdir(folder, { recursive: true })
    const response = await net.fetch(asset.url, { headers: { 'User-Agent': 'Type-o-maths-updater' } })
    if (!response.ok || !response.body) throw new Error(`The download failed (${response.status}).`)

    const total = asset.size || Number(response.headers.get('content-length')) || 0
    const hash = createHash('sha256')
    const file = await open(partial, 'w')
    let received = 0
    let lastSent = 0
    const reader = response.body.getReader()
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        await file.write(value)
        hash.update(value)
        received += value.length
        if (received - lastSent > 256 * 1024 || received === total) {
          lastSent = received
          getWindow()?.webContents.send('update:progress', { received, total })
        }
      }
    } finally {
      await file.close()
    }

    if (asset.size && received !== asset.size) throw new Error('The download is incomplete. Try again.')
    const expected = asset.digest?.replace(/^sha256:/, '')
    if (expected && hash.digest('hex') !== expected) {
      throw new Error('The downloaded file is damaged (checksum mismatch). Try again.')
    }
    await rename(partial, target)
    downloadedPath = target
    getWindow()?.webContents.send('update:available', info())
  } catch (err) {
    await rm(partial, { force: true })
    throw err
  } finally {
    downloading = false
  }
}

/**
 * Quits (saving the open exercise as on any quit), then starts the installer. If the
 * student cancels quitting, nothing is started.
 */
async function installAndQuit(quit: () => void): Promise<void> {
  const installer = downloadedPath
  if (!installer) throw new Error('The update has not been downloaded yet.')
  if (platform === 'win32') {
    // The installer replaces the app's files: start it once the app has quit.
    installOnQuit = () => spawn(installer, [], { detached: true, stdio: 'ignore' }).unref()
  } else {
    // Finder shows the disk image; the student drags the app to Applications once it has quit.
    const failure = await shell.openPath(installer)
    if (failure) throw new Error(failure)
  }
  quit()
}

export function registerUpdater(windowGetter: () => BrowserWindow | null, quit: () => void): void {
  getWindow = windowGetter

  ipcMain.handle('update:current', () => info())
  ipcMain.handle('update:download', () => download())
  ipcMain.handle('update:install', () => installAndQuit(quit))
  ipcMain.handle('update:open-page', () => {
    if (release) void shell.openExternal(`https://github.com/pierreg256/type-o-maths/releases/tag/v${release.version}`)
  })

  app.on('will-quit', () => {
    installOnQuit?.()
    installOnQuit = null
  })

  // Only installed apps check by themselves (and tests, through their local feed).
  if (app.isPackaged || testFeed) {
    setTimeout(() => void check(false), testFeed ? 500 : FIRST_CHECK_DELAY_MS)
    setInterval(() => void check(false), CHECK_INTERVAL_MS)
  }
}

/** Help → Check for Updates… */
export function checkForUpdatesNow(): void {
  void check(true)
}
