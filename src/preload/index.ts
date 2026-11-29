import { contextBridge, ipcRenderer } from 'electron'
import type { LibraryAction, LibraryState, MenuCommand, TypeOMathsApi, UpdateInfo } from '@shared/api'

const api: TypeOMathsApi = {
  loadInitial: () => ipcRenderer.invoke('doc:load-initial'),
  openFile: () => ipcRenderer.invoke('doc:open'),
  saveFile: (path, content) => ipcRenderer.invoke('doc:save', path, content),
  saveFileAs: (content) => ipcRenderer.invoke('doc:save-as', content),
  confirmDiscard: () => ipcRenderer.invoke('doc:confirm-discard'),
  setDocumentState: (state) => ipcRenderer.send('doc:state', state),
  closeConfirmed: () => ipcRenderer.send('app:close-confirmed'),
  loadConfig: (path) => ipcRenderer.invoke('doc:config', path),
  revealExportedPdf: () => ipcRenderer.send('doc:reveal-pdf'),
  exportPdf: (source, documentPath) => ipcRenderer.invoke('doc:export-pdf', source, documentPath),
  getPrintJob: () => ipcRenderer.invoke('print:job'),
  printReady: (page) => ipcRenderer.send('print:ready', page),
  getLibrary: () => ipcRenderer.invoke('library:get'),
  chooseLibrary: () => ipcRenderer.invoke('library:choose'),
  openPath: (path) => ipcRenderer.invoke('library:open', path),
  openGettingStarted: () => ipcRenderer.invoke('library:getting-started'),
  onLibraryOpen: (callback) => {
    ipcRenderer.on('library:open-request', (_event, path: string) => callback(path))
  },
  createExercise: (folder, name) => ipcRenderer.invoke('library:create-exercise', folder, name),
  createChapter: (parent, name) => ipcRenderer.invoke('library:create-chapter', parent, name),
  renameEntry: (path, newName) => ipcRenderer.invoke('library:rename', path, newName),
  moveEntry: (path, targetFolder) => ipcRenderer.invoke('library:move', path, targetFolder),
  trashEntry: (path) => ipcRenderer.invoke('library:trash', path),
  searchLibrary: (query) => ipcRenderer.invoke('library:search', query),
  showLibraryMenu: (path, kind) => ipcRenderer.send('library:menu', path, kind),
  onLibraryChanged: (callback) => {
    ipcRenderer.on('library:changed', (_event, state: LibraryState) => callback(state))
  },
  onLibraryAction: (callback) => {
    ipcRenderer.on('library:action', (_event, action: LibraryAction) => callback(action))
  },
  onLibraryTrashed: (callback) => {
    ipcRenderer.on('library:trashed', (_event, path: string) => callback(path))
  },
  currentUpdate: () => ipcRenderer.invoke('update:current'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openUpdatePage: () => ipcRenderer.invoke('update:open-page'),
  onUpdateAvailable: (callback) => {
    ipcRenderer.on('update:available', (_event, info: UpdateInfo) => callback(info))
  },
  onUpdateProgress: (callback) => {
    ipcRenderer.on('update:progress', (_event, progress: { received: number; total: number }) => callback(progress))
  },
  saveImage: (documentPath, bytes, type, name) => ipcRenderer.invoke('image:save', documentPath, bytes, type, name),
  chooseImages: (documentPath) => ipcRenderer.invoke('image:choose', documentPath),
  onMenuCommand: (callback) => {
    ipcRenderer.on('menu', (_event, command: MenuCommand) => callback(command))
  },
  onBeforeClose: (callback) => {
    ipcRenderer.on('app:before-close', () => callback())
  }
}

contextBridge.exposeInMainWorld('api', api)
