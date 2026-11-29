import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, net, protocol, shell } from 'electron'
import type { MenuItemConstructorOptions } from 'electron'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Appearance, DiscardChoice, MenuCommand, OpenedDocument } from '@shared/api'
import { loadSettings, saveSettings, type Settings } from './settings'
import { WELCOME_DOCUMENT } from './welcome'
import { loadConfigLayers } from './config'
import { registerPrintIpc, renderPdf } from './pdf'
import { openGettingStarted, registerLibraryIpc, watchLibrary, type LibraryContext } from './libraryIpc'
import { isInside } from './library'
import { checkForUpdatesNow, registerUpdater } from './updater'
import { IMAGE_EXTENSION, saveImage, ImageError } from './images'
import { ASSET_SCHEME } from '@render/images'

// Local images of the exercises are served to the preview and the PDF through this scheme.
protocol.registerSchemesAsPrivileged([
  { scheme: ASSET_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
])

// Isolated profile for automated tests.
if (process.env.TOM_USER_DATA) app.setPath('userData', process.env.TOM_USER_DATA)

const APP_NAME = 'Type-o-maths'
const MARKDOWN_FILTERS = [{ name: 'Markdown', extensions: ['md', 'markdown'] }]

let settings: Settings
let mainWindow: BrowserWindow | null = null
let documentState: { path: string | null; dirty: boolean } = { path: null, dirty: false }
let closeConfirmed = false

/**
 * Paths the user picked in a dialog (or reopened from settings). With the library folder,
 * the only places the renderer may write.
 */
const grantedPaths = new Set<string>()

function mayWrite(path: string): boolean {
  return grantedPaths.has(path) || (settings.libraryRoot !== null && isInside(settings.libraryRoot, path))
}

/** Images may be read from the library and from the folders of files opened via a dialog. */
function mayReadImage(path: string): boolean {
  if (!IMAGE_EXTENSION.test(path)) return false
  if (settings.libraryRoot !== null && isInside(settings.libraryRoot, path)) return true
  for (const granted of grantedPaths) if (isInside(dirname(granted), path)) return true
  return false
}

function registerAssetProtocol(): void {
  protocol.handle(ASSET_SCHEME, async (request) => {
    let path = ''
    try {
      path = decodeURIComponent(new URL(request.url).pathname.slice(1))
    } catch {
      return new Response('Bad request', { status: 400 })
    }
    if (!mayReadImage(path)) return new Response('Not allowed', { status: 403 })
    try {
      return await net.fetch(pathToFileURL(path).toString())
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}

const libraryContext: LibraryContext = {
  window: () => mainWindow,
  root: () => settings.libraryRoot,
  setRoot: (root) => {
    settings.libraryRoot = root
    saveSettings(settings)
  },
  rememberFile: (path) => rememberFile(path),
  isGranted: (path) => grantedPaths.has(path)
}

function applyAppearance(appearance: Appearance): void {
  nativeTheme.themeSource = appearance
  settings.appearance = appearance
  saveSettings(settings)
  buildMenu()
}

function rememberFile(path: string): void {
  grantedPaths.add(path)
  settings.lastFile = path
  saveSettings(settings)
  app.addRecentDocument(path)
}

function updateTitle(): void {
  if (!mainWindow) return
  const name = documentState.path ? basename(documentState.path) : 'Untitled'
  mainWindow.setTitle(`${documentState.dirty ? '• ' : ''}${name} — ${APP_NAME}`)
  if (process.platform === 'darwin') {
    mainWindow.setRepresentedFilename(documentState.path ?? '')
    mainWindow.setDocumentEdited(documentState.dirty)
  }
}

/** Writes through a temporary file so a crash never leaves a half-written exercise. */
async function writeAtomically(path: string, content: string | Uint8Array): Promise<void> {
  const temp = join(dirname(path), `.${basename(path)}.tmp`)
  await writeFile(temp, content)
  await rename(temp, path)
}

function sendMenu(command: MenuCommand): void {
  mainWindow?.webContents.send('menu', command)
}

function buildMenu(): void {
  const isMac = process.platform === 'darwin'
  const appearanceItem = (label: string, value: Appearance): MenuItemConstructorOptions => ({
    id: `appearance-${value}`,
    label,
    type: 'radio',
    checked: settings.appearance === value,
    click: () => applyAppearance(value)
  })

  const checkUpdates: MenuItemConstructorOptions = {
    id: 'check-updates',
    label: 'Check for Updates…',
    click: () => checkForUpdatesNow()
  }

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: APP_NAME,
            submenu: [
              { role: 'about' as const },
              checkUpdates,
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const }
            ]
          }
        ]
      : []),
    {
      label: 'File',
      submenu: [
        { id: 'file-new', label: 'New', accelerator: 'CmdOrCtrl+N', click: () => sendMenu('new') },
        { id: 'file-open', label: 'Open…', accelerator: 'CmdOrCtrl+O', click: () => sendMenu('open') },
        { id: 'file-quick-open', label: 'Find Exercise…', accelerator: 'CmdOrCtrl+P', click: () => sendMenu('quick-open') },
        {
          id: 'library-choose',
          label: 'Choose Library Folder…',
          click: () => sendMenu('choose-library')
        },
        { type: 'separator' },
        { id: 'file-save', label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => sendMenu('save') },
        { id: 'file-save-as', label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendMenu('save-as') },
        { type: 'separator' },
        { id: 'file-export-pdf', label: 'Export PDF…', accelerator: 'CmdOrCtrl+E', click: () => sendMenu('export-pdf') },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
        { type: 'separator' },
        {
          id: 'edit-format',
          label: 'Format Document',
          accelerator: 'CmdOrCtrl+Shift+F',
          click: () => sendMenu('format')
        }
      ]
    },
    {
      label: 'Insert',
      submenu: [
        {
          id: 'insert-inline-math',
          label: 'Inline Math  $…$',
          accelerator: 'CmdOrCtrl+M',
          click: () => sendMenu('insert-inline-math')
        },
        {
          id: 'insert-display-math',
          label: 'Display Math  $$…$$',
          accelerator: 'CmdOrCtrl+Shift+M',
          click: () => sendMenu('insert-display-math')
        },
        {
          id: 'insert-image',
          label: 'Image…',
          accelerator: 'CmdOrCtrl+Shift+I',
          click: () => sendMenu('insert-image')
        },
        {
          id: 'insert-graph',
          label: 'Graph',
          accelerator: 'CmdOrCtrl+Shift+G',
          click: () => sendMenu('insert-graph')
        },
        {
          id: 'insert-numbered-equation',
          label: 'Numbered Equation',
          accelerator: 'CmdOrCtrl+Alt+M',
          click: () => sendMenu('insert-numbered-equation')
        },
        { type: 'separator' },
        {
          id: 'toggle-symbols',
          label: 'Symbols…',
          accelerator: 'CmdOrCtrl+Shift+P',
          click: () => sendMenu('toggle-symbols')
        }
      ]
    },
    {
      label: 'View',
      submenu: [
        {
          id: 'toggle-library',
          label: 'Library',
          accelerator: 'CmdOrCtrl+Shift+L',
          click: () => sendMenu('toggle-library')
        },
        {
          label: 'Appearance',
          submenu: [
            appearanceItem('System', 'system'),
            appearanceItem('Light', 'light'),
            appearanceItem('Dark', 'dark')
          ]
        },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [{ role: 'reload' as const }, { role: 'toggleDevTools' as const }])
      ]
    },
    // Cmd+M inserts maths here, so Minimize keeps no shortcut.
    {
      label: 'Window',
      role: 'window',
      submenu: [
        { role: 'minimize', accelerator: '' },
        { role: 'zoom' },
        ...(isMac ? [{ type: 'separator' as const }, { role: 'front' as const }] : [{ role: 'close' as const }])
      ]
    },
    {
      role: 'help',
      submenu: [
        // On macOS, "About" lives in the application menu.
        ...(isMac ? [] : [{ id: 'help-about', label: `About ${APP_NAME}`, click: () => void showAbout() }, checkUpdates]),
        {
          id: 'help-getting-started',
          label: 'Open Getting Started Library',
          click: () => void openGettingStarted(libraryContext)
        },
        {
          label: 'Release Notes',
          click: () => void shell.openExternal('https://github.com/pierreg256/type-o-maths/blob/main/CHANGELOG.md')
        }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

async function showAbout(): Promise<void> {
  const options = {
    type: 'info' as const,
    title: `About ${APP_NAME}`,
    message: `${APP_NAME} ${app.getVersion()}`,
    detail: `Markdown + LaTeX editor for physics exercises.\nElectron ${process.versions.electron}`
  }
  if (mainWindow) await dialog.showMessageBox(mainWindow, options)
  else await dialog.showMessageBox(options)
}

function registerIpc(): void {
  ipcMain.handle('doc:load-initial', async (): Promise<OpenedDocument> => {
    const last = settings.lastFile
    if (last && existsSync(last)) {
      try {
        const content = await readFile(last, 'utf8')
        grantedPaths.add(last)
        return { path: last, content }
      } catch {
        // Fall through to the welcome document.
      }
    }
    return { path: null, content: WELCOME_DOCUMENT }
  })

  ipcMain.handle('doc:open', async (): Promise<OpenedDocument | null> => {
    if (!mainWindow) return null
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: MARKDOWN_FILTERS
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const path = result.filePaths[0]
    const content = await readFile(path, 'utf8')
    rememberFile(path)
    return { path, content }
  })

  ipcMain.handle('doc:save', async (_event, path: string, content: string): Promise<void> => {
    if (!mayWrite(path)) throw new Error('Saving to this location was not allowed.')
    await writeAtomically(path, content)
  })

  ipcMain.handle('doc:save-as', async (_event, content: string): Promise<string | null> => {
    if (!mainWindow) return null
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: documentState.path ?? 'Untitled.md',
      filters: MARKDOWN_FILTERS
    })
    if (result.canceled || !result.filePath) return null
    const path = result.filePath.endsWith('.md') ? result.filePath : `${result.filePath}.md`
    grantedPaths.add(path)
    await writeAtomically(path, content)
    rememberFile(path)
    return path
  })

  // The renderer may only point at documents the user opened or saved.
  const knownPath = (path: unknown): string | null => (typeof path === 'string' && mayWrite(path) ? path : null)

  ipcMain.handle('doc:config', (_event, path: unknown) => loadConfigLayers(knownPath(path)))

  const imageError = (err: unknown): never => {
    if (err instanceof ImageError) throw new Error(err.message)
    console.error(err)
    throw new Error('The image could not be saved next to the exercise.')
  }

  ipcMain.handle(
    'image:save',
    async (_event, documentPath: unknown, bytes: Uint8Array, type: string, name: string | null): Promise<string> => {
      const target = knownPath(documentPath)
      if (!target) throw new Error('Save the exercise first: images are stored next to it.')
      try {
        return await saveImage(target, new Uint8Array(bytes), String(type ?? ''), name ? String(name) : null)
      } catch (err) {
        return imageError(err)
      }
    }
  )

  ipcMain.handle('image:choose', async (_event, documentPath: unknown): Promise<string[]> => {
    const target = knownPath(documentPath)
    if (!mainWindow || !target) throw new Error('Save the exercise first: images are stored next to it.')
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Insert Image',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }]
    })
    if (result.canceled) return []
    const saved: string[] = []
    for (const file of result.filePaths) {
      try {
        saved.push(await saveImage(target, await readFile(file), '', basename(file)))
      } catch (err) {
        imageError(err)
      }
    }
    return saved
  })

  let lastExportedPdf: string | undefined
  ipcMain.on('doc:reveal-pdf', (event) => {
    if (event.sender === mainWindow?.webContents && lastExportedPdf) shell.showItemInFolder(lastExportedPdf)
  })

  ipcMain.handle('doc:export-pdf', async (_event, source: string, path: unknown): Promise<string | null> => {
    if (!mainWindow) return null
    const documentPath = knownPath(path)
    const defaultPath = documentPath
      ? documentPath.replace(/\.(md|markdown)$/i, '') + '.pdf'
      : join(app.getPath('documents'), 'Untitled.pdf')
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath,
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    if (result.canceled || !result.filePath) return null
    const pdfPath = result.filePath.toLowerCase().endsWith('.pdf') ? result.filePath : `${result.filePath}.pdf`

    const layers = await loadConfigLayers(documentPath)
    const pdf = await renderPdf({ source, layers, documentPath }, preloadPath(), (win) => loadRendererPage(win, 'print.html'))
    await writeAtomically(pdfPath, pdf)
    lastExportedPdf = pdfPath
    if (!process.env.TOM_NO_OPEN) void shell.openPath(pdfPath)
    return pdfPath
  })

  ipcMain.handle('doc:confirm-discard', async (): Promise<DiscardChoice> => {
    if (!mainWindow) return 'cancel'
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['Save', "Don't Save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      message: 'Do you want to save this document?',
      detail: 'Your changes will be lost if you don’t save them.'
    })
    return (['save', 'discard', 'cancel'] as const)[response]
  })

  ipcMain.on('doc:state', (_event, state: { path: string | null; dirty: boolean }) => {
    documentState = state
    updateTitle()
  })

  ipcMain.on('app:close-confirmed', () => {
    closeConfirmed = true
    mainWindow?.close()
  })
}

function preloadPath(): string {
  return join(import.meta.dirname, '../preload/index.cjs')
}

function loadRendererPage(win: BrowserWindow, page: string): Promise<void> {
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    return win.loadURL(`${process.env.ELECTRON_RENDERER_URL}/${page}`)
  }
  return win.loadFile(join(import.meta.dirname, '../renderer', page))
}

/** Icon for the dock and the window when running from the sources (installers embed theirs). */
function devIcon(): string | undefined {
  if (app.isPackaged) return undefined
  const path = join(app.getAppPath(), 'build', 'icon.png')
  return existsSync(path) ? path : undefined
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    icon: devIcon(),
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 500,
    show: false,
    title: APP_NAME,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1f22' : '#f4f4f2',
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  // The window title reflects the document, not the HTML <title>.
  mainWindow.on('page-title-updated', (event) => event.preventDefault())

  // Links in the preview open in the default browser, never inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow?.webContents.getURL()) {
      event.preventDefault()
      if (url.startsWith('https:') || url.startsWith('http:')) void shell.openExternal(url)
    }
  })

  // Let the renderer save (named file) or ask (untitled file) before closing.
  mainWindow.on('close', (event) => {
    if (documentState.dirty && !closeConfirmed) {
      event.preventDefault()
      mainWindow?.webContents.send('app:before-close')
    }
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  void loadRendererPage(mainWindow, 'index.html')
}

app.whenReady().then(() => {
  app.setName(APP_NAME)
  app.setAboutPanelOptions({
    applicationName: APP_NAME,
    applicationVersion: app.getVersion(),
    version: '',
    copyright: 'Markdown + LaTeX editor for physics exercises'
  })
  const icon = devIcon()
  if (icon && process.platform === 'darwin') app.dock?.setIcon(icon)
  settings = loadSettings()
  nativeTheme.themeSource = settings.appearance
  registerIpc()
  registerAssetProtocol()
  registerPrintIpc()
  registerLibraryIpc(libraryContext)
  registerUpdater(() => mainWindow, () => {
    closeConfirmed = true
    app.quit()
  })
  watchLibrary(libraryContext)
  buildMenu()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      closeConfirmed = false
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  app.quit()
})
