import { app, BrowserWindow, dialog, ipcMain, Menu, shell, type MenuItemConstructorOptions } from 'electron'
import { watch, existsSync, type FSWatcher } from 'node:fs'
import { cp, readFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { LibraryAction, LibraryState, OpenedDocument } from '@shared/api'
import {
  createChapter,
  createExercise,
  isInside,
  LibraryError,
  moveEntry,
  readTree,
  renameEntry,
  searchLibrary
} from './library'

export interface LibraryContext {
  window(): BrowserWindow | null
  root(): string | null
  setRoot(root: string): void
  /** Lets the renderer read and save this file, and remembers it as the last one opened. */
  rememberFile(path: string): void
  /** True if the renderer may open this path outside the library (opened from a dialog before). */
  isGranted(path: string): boolean
}

let watcher: FSWatcher | null = null
let changeTimer: ReturnType<typeof setTimeout> | undefined

async function state(ctx: LibraryContext): Promise<LibraryState> {
  const root = ctx.root()
  if (!root || !existsSync(root)) return { root: null, tree: null }
  return { root, tree: await readTree(root) }
}

/** Refreshes the sidebar when anything changes in the library folder, from any program. */
export function watchLibrary(ctx: LibraryContext): void {
  watcher?.close()
  watcher = null
  const root = ctx.root()
  if (!root || !existsSync(root)) return
  try {
    watcher = watch(root, { recursive: true }, () => {
      clearTimeout(changeTimer)
      changeTimer = setTimeout(async () => {
        ctx.window()?.webContents.send('library:changed', await state(ctx))
      }, 150)
    })
  } catch (err) {
    console.error('Cannot watch the library folder', err)
  }
}

/** A path sent by the renderer, accepted only inside the library. */
function inLibrary(ctx: LibraryContext, path: unknown): string {
  const root = ctx.root()
  if (typeof path !== 'string' || !root || !isInside(root, path)) {
    throw new LibraryError('This location is not in the library.')
  }
  return path
}

/** Errors meant for the student keep their message; others are logged. */
async function friendly<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (err) {
    if (err instanceof LibraryError) throw new Error(err.message)
    console.error(err)
    throw new Error('The library could not be updated. Check the folder still exists.')
  }
}

/** Asks first, then moves a chapter or an exercise to the Trash (recoverable). */
async function trashWithConfirmation(ctx: LibraryContext, target: string): Promise<boolean> {
  if (target === ctx.root()) return false
  const win = ctx.window()
  const isFolder = !/\.(md|markdown)$/i.test(target)
  const name = basename(target).replace(/\.(md|markdown)$/i, '')
  const options = {
    type: 'warning' as const,
    buttons: ['Move to Trash', 'Cancel'],
    defaultId: 0,
    cancelId: 1,
    message: isFolder ? `Move the chapter "${name}" and everything in it to the Trash?` : `Move "${name}" to the Trash?`,
    detail: 'You can get it back from the Trash.'
  }
  const { response } = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options)
  if (response !== 0) return false
  await shell.trashItem(target)
  win?.webContents.send('library:trashed', target)
  return true
}

export const GETTING_STARTED_FOLDER = 'Type-o-maths Getting Started'

/** The example library shipped with the app (resources/getting-started). */
function gettingStartedSource(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'getting-started')
    : join(app.getAppPath(), 'resources', 'getting-started')
}

/**
 * Copies the example library into Documents (once: an existing copy, with the student's
 * changes, is reopened as it is), makes it the library and opens its first page.
 * Resolves to the new state, or null if the student kept the current library.
 */
export async function openGettingStarted(ctx: LibraryContext): Promise<LibraryState | null> {
  const target = join(app.getPath('documents'), GETTING_STARTED_FOLDER)
  const current = ctx.root()
  const win = ctx.window()
  if (current && current !== target && existsSync(current) && win) {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      buttons: ['Open the Getting Started library', 'Cancel'],
      defaultId: 0,
      cancelId: 1,
      message: 'Open the Getting Started library?',
      detail: `It replaces "${basename(current)}" in the sidebar. To come back, use File → Choose Library Folder…`
    })
    if (response !== 0) return null
  }
  if (!existsSync(target)) await cp(gettingStartedSource(), target, { recursive: true, errorOnExist: false, force: false })
  ctx.setRoot(target)
  watchLibrary(ctx)
  const next = await state(ctx)
  win?.webContents.send('library:changed', next)
  const start = join(target, 'Start here.md')
  if (existsSync(start)) win?.webContents.send('library:open-request', start)
  return next
}

export function registerLibraryIpc(ctx: LibraryContext): void {
  ipcMain.handle('library:getting-started', () => openGettingStarted(ctx))

  ipcMain.handle('library:get', () => state(ctx))

  ipcMain.handle('library:choose', async (): Promise<LibraryState | null> => {
    const win = ctx.window()
    if (!win) return null
    const result = await dialog.showOpenDialog(win, {
      title: 'Choose the library folder',
      message: 'Choose (or create) the folder that will hold your chapters and exercises.',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    ctx.setRoot(result.filePaths[0])
    watchLibrary(ctx)
    return state(ctx)
  })

  ipcMain.handle('library:open', async (_event, path: unknown): Promise<OpenedDocument> => {
    const root = ctx.root()
    const allowed =
      typeof path === 'string' && ((root !== null && isInside(root, path)) || ctx.isGranted(path))
    if (!allowed) throw new Error('This file is not in the library.')
    const content = await readFile(path as string, 'utf8')
    ctx.rememberFile(path as string)
    return { path: path as string, content }
  })

  ipcMain.handle('library:create-exercise', (_event, folder: unknown, name: string) =>
    friendly(async () => {
      const path = await createExercise(inLibrary(ctx, folder), name)
      ctx.rememberFile(path)
      return path
    })
  )

  ipcMain.handle('library:create-chapter', (_event, parent: unknown, name: string) =>
    friendly(() => createChapter(inLibrary(ctx, parent), name))
  )

  ipcMain.handle('library:rename', (_event, path: unknown, newName: string) =>
    friendly(async () => {
      const from = inLibrary(ctx, path)
      if (from === ctx.root()) throw new LibraryError('The library folder itself cannot be renamed here.')
      return renameEntry(from, newName)
    })
  )

  ipcMain.handle('library:move', (_event, path: unknown, target: unknown) =>
    friendly(async () => {
      const from = inLibrary(ctx, path)
      if (from === ctx.root()) throw new LibraryError('The library folder cannot be moved.')
      return moveEntry(from, inLibrary(ctx, target))
    })
  )

  ipcMain.handle('library:trash', (_event, path: unknown) => trashWithConfirmation(ctx, inLibrary(ctx, path)))

  ipcMain.handle('library:search', async (_event, query: string) => {
    const root = ctx.root()
    if (!root) return []
    return searchLibrary(root, String(query ?? ''))
  })

  ipcMain.on('library:menu', (_event, path: unknown, kind: 'folder' | 'file' | 'root') => {
    const win = ctx.window()
    const root = ctx.root()
    if (!win || !root || typeof path !== 'string' || !isInside(root, path)) return
    const send = (action: LibraryAction['action'], target = path) =>
      win.webContents.send('library:action', { action, path: target } satisfies LibraryAction)
    const folder = kind === 'file' ? dirname(path) : path

    const items: MenuItemConstructorOptions[] = [
      { label: 'New Exercise', click: () => send('new-exercise', folder) },
      { label: 'New Chapter', click: () => send('new-chapter', folder) }
    ]
    if (kind !== 'root') {
      items.push(
        { type: 'separator' },
        { label: 'Rename', click: () => send('rename') },
        {
          label: process.platform === 'darwin' ? 'Show in Finder' : 'Show in Explorer',
          click: () => shell.showItemInFolder(path)
        },
        { type: 'separator' },
        { label: 'Move to Trash', click: () => void trashWithConfirmation(ctx, path) }
      )
    } else {
      items.push(
        { type: 'separator' },
        {
          label: process.platform === 'darwin' ? 'Show in Finder' : 'Show in Explorer',
          click: () => void shell.openPath(path)
        }
      )
    }
    Menu.buildFromTemplate(items).popup({ window: win })
  })
}
