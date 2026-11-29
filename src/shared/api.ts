export type Appearance = 'system' | 'light' | 'dark'

export interface OpenedDocument {
  path: string | null
  content: string
}

export type MenuCommand =
  | 'new'
  | 'open'
  | 'save'
  | 'save-as'
  | 'export-pdf'
  | 'insert-inline-math'
  | 'insert-display-math'
  | 'insert-numbered-equation'
  | 'insert-image'
  | 'insert-graph'
  | 'format'
  | 'toggle-symbols'
  | 'toggle-library'
  | 'choose-library'
  | 'quick-open'

/** A `typeomaths.yaml` file (or the front matter), as raw text. Mirrors @render/frontmatter. */
export interface ConfigLayerData {
  source: string
  text: string
}

/** A chapter (folder) or an exercise (`.md` file) of the library. */
export interface LibraryNode {
  /** Folder name, or file name without `.md`. */
  name: string
  path: string
  kind: 'folder' | 'file'
  title?: string
  children?: LibraryNode[]
}

export interface LibraryState {
  root: string | null
  tree: LibraryNode | null
}

export interface SearchResult {
  path: string
  name: string
  title: string | null
  /** Chapter path relative to the library root ('' at the root). */
  chapter: string
  /** Text around the first match in the content, if the match is not in the name. */
  snippet: string
}

/** Something chosen in the library's right-click menu that the sidebar carries out. */
export interface LibraryAction {
  action: 'new-exercise' | 'new-chapter' | 'rename'
  path: string
}

/** A newer version found on GitHub. */
export interface UpdateInfo {
  version: string
  currentVersion: string
  /** Release notes (Markdown, from the changelog). */
  notes: string
  /** False when there is no installer for this computer: offer the download page instead. */
  canInstall: boolean
  platform: 'mac' | 'windows' | 'other'
  downloaded: boolean
}

/** What the hidden print window renders. */
export interface PrintJob {
  source: string
  layers: ConfigLayerData[]
  /** The exercise's file, to find its images (null when unsaved). */
  documentPath: string | null
}

export type DiscardChoice = 'save' | 'discard' | 'cancel'

/** API exposed by the preload script on `window.api`. */
export interface TypeOMathsApi {
  /** Document to show at startup: the last opened file, or the welcome document. */
  loadInitial(): Promise<OpenedDocument>
  /** Shows the Open dialog. Resolves to null when cancelled. */
  openFile(): Promise<OpenedDocument | null>
  /** Writes to a path previously granted by an Open or Save dialog. */
  saveFile(path: string, content: string): Promise<void>
  /** Shows the Save dialog and writes the file. Resolves to the new path, or null when cancelled. */
  saveFileAs(content: string): Promise<string | null>
  /** Asks what to do with unsaved changes in an untitled document. */
  confirmDiscard(): Promise<DiscardChoice>
  /** Tells the main process the current document's path and dirty state (window title, close guard). */
  setDocumentState(state: { path: string | null; dirty: boolean }): void
  /** Confirms the window may close (after the renderer flushed or discarded changes). */
  closeConfirmed(): void
  /** `typeomaths.yaml` files that apply to a document, from the outermost folder inwards. */
  loadConfig(path: string | null): Promise<ConfigLayerData[]>
  /** Shows the last exported PDF in Finder / Explorer. */
  revealExportedPdf(): void
  /** Asks where to save, renders the PDF and opens it. Resolves to the PDF path, or null when cancelled. */
  exportPdf(source: string, documentPath: string | null): Promise<string | null>
  /** Print window only: the document to render. */
  getPrintJob(): Promise<PrintJob>
  /** Print window only: rendering finished (fonts and images loaded); gives the page size. */
  printReady(page: { widthMm: number; heightMm: number }): void
  /** The library folder and its tree (null when none was chosen yet). */
  getLibrary(): Promise<LibraryState>
  /** Asks for the library folder. Resolves to the new state, or null when cancelled. */
  chooseLibrary(): Promise<LibraryState | null>
  /** Copies (once) and opens the example library; null if the student kept the current one. */
  openGettingStarted(): Promise<LibraryState | null>
  /** The main process asks to open an exercise (first page of the Getting Started library). */
  onLibraryOpen(callback: (path: string) => void): void
  /** Opens an exercise of the library (or a file opened before). */
  openPath(path: string): Promise<OpenedDocument>
  createExercise(folder: string, name: string): Promise<string>
  createChapter(parent: string, name: string): Promise<string>
  /** Resolves to the new path. */
  renameEntry(path: string, newName: string): Promise<string>
  /** Resolves to the new path. */
  moveEntry(path: string, targetFolder: string): Promise<string>
  /** Asks for confirmation, then moves to the Trash. Resolves to true if done. */
  trashEntry(path: string): Promise<boolean>
  searchLibrary(query: string): Promise<SearchResult[]>
  /** Shows the right-click menu of a chapter, an exercise, or the library root. */
  showLibraryMenu(path: string, kind: 'folder' | 'file' | 'root'): void
  /** The library changed on disk (any program). */
  onLibraryChanged(callback: (state: LibraryState) => void): void
  /** A right-click menu choice the sidebar must carry out. */
  onLibraryAction(callback: (action: LibraryAction) => void): void
  /** A chapter or exercise went to the Trash. */
  onLibraryTrashed(callback: (path: string) => void): void
  /** The update already found, if any (the app may have started before the renderer listened). */
  currentUpdate(): Promise<UpdateInfo | null>
  /** Downloads the installer and checks it. Rejects with a message the student can read. */
  downloadUpdate(): Promise<void>
  /** Quits (saving as usual), then opens (macOS) or runs (Windows) the installer. */
  installUpdate(): Promise<void>
  /** Opens the release page in the browser. */
  openUpdatePage(): Promise<void>
  onUpdateAvailable(callback: (info: UpdateInfo) => void): void
  onUpdateProgress(callback: (progress: { received: number; total: number }) => void): void
    /** Stores image bytes in `images/` next to the exercise; resolves to the Markdown path. */
  saveImage(documentPath: string, bytes: Uint8Array, type: string, name: string | null): Promise<string>
  /** Asks for image files and copies them next to the exercise; resolves to their Markdown paths. */
  chooseImages(documentPath: string): Promise<string[]>
  onMenuCommand(callback: (command: MenuCommand) => void): void
  onBeforeClose(callback: () => void): void
}
