import { BrowserWindow, ipcMain, type IpcMainEvent } from 'electron'
import type { PrintJob } from '@shared/api'

const RENDER_TIMEOUT_MS = 20_000
const jobs = new Map<number, PrintJob>()

const A4 = { widthMm: 210, heightMm: 297 }

/** Page size sent by the print window, checked (it comes from a renderer). */
function validPage(page: unknown): { widthMm: number; heightMm: number } {
  const { widthMm, heightMm } = (page ?? {}) as Record<string, unknown>
  const ok = (n: unknown): n is number => typeof n === 'number' && n >= 50 && n <= 1000
  return ok(widthMm) && ok(heightMm) ? { widthMm, heightMm } : A4
}

export function registerPrintIpc(): void {
  ipcMain.handle('print:job', (event) => {
    const job = jobs.get(event.sender.id)
    if (!job) throw new Error('No print job for this window.')
    return job
  })
}

/**
 * Renders a document to PDF in a hidden window running the same render pipeline as the
 * preview, with the print stylesheet. Page size, margins, header and footer come from the
 * CSS `@page` rule.
 */
export async function renderPdf(
  job: PrintJob,
  preload: string,
  loadPage: (win: BrowserWindow) => Promise<void>
): Promise<Uint8Array> {
  const win = new BrowserWindow({
    show: false,
    width: 794,
    height: 1123,
    webPreferences: { preload, contextIsolation: true, sandbox: true, nodeIntegration: false }
  })
  const id = win.webContents.id
  jobs.set(id, job)

  let onReady: ((event: IpcMainEvent, page: unknown) => void) | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const ready = new Promise<{ widthMm: number; heightMm: number }>((resolve, reject) => {
      onReady = (event, page: unknown) => {
        if (event.sender.id === id) resolve(validPage(page))
      }
      ipcMain.on('print:ready', onReady)
      timer = setTimeout(() => reject(new Error('The PDF took too long to render.')), RENDER_TIMEOUT_MS)
    })
    await loadPage(win)
    const page = await ready
    const pdf = await win.webContents.printToPDF({
      // The CSS @page size wins; this is the same size, so the default (Letter) is never used.
      pageSize: { width: page.widthMm / 25.4, height: page.heightMm / 25.4 },
      preferCSSPageSize: true,
      printBackground: true,
      generateDocumentOutline: true,
      generateTaggedPDF: true
    })
    return pdf
  } finally {
    clearTimeout(timer)
    if (onReady) ipcMain.off('print:ready', onReady)
    jobs.delete(id)
    win.destroy()
  }
}
