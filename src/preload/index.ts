import { contextBridge, ipcRenderer } from 'electron'
import type { MenuCommand, TypeOMathsApi } from '@shared/api'

const api: TypeOMathsApi = {
  loadInitial: () => ipcRenderer.invoke('doc:load-initial'),
  openFile: () => ipcRenderer.invoke('doc:open'),
  saveFile: (path, content) => ipcRenderer.invoke('doc:save', path, content),
  saveFileAs: (content) => ipcRenderer.invoke('doc:save-as', content),
  confirmDiscard: () => ipcRenderer.invoke('doc:confirm-discard'),
  setDocumentState: (state) => ipcRenderer.send('doc:state', state),
  closeConfirmed: () => ipcRenderer.send('app:close-confirmed'),
  loadConfig: (path) => ipcRenderer.invoke('doc:config', path),
  exportPdf: (source, documentPath) => ipcRenderer.invoke('doc:export-pdf', source, documentPath),
  getPrintJob: () => ipcRenderer.invoke('print:job'),
  printReady: (page) => ipcRenderer.send('print:ready', page),
  onMenuCommand: (callback) => {
    ipcRenderer.on('menu', (_event, command: MenuCommand) => callback(command))
  },
  onBeforeClose: (callback) => {
    ipcRenderer.on('app:before-close', () => callback())
  }
}

contextBridge.exposeInMainWorld('api', api)
