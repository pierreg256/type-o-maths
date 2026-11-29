export type Appearance = 'system' | 'light' | 'dark'

export interface OpenedDocument {
  path: string | null
  content: string
}

export type MenuCommand = 'new' | 'open' | 'save' | 'save-as'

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
  onMenuCommand(callback: (command: MenuCommand) => void): void
  onBeforeClose(callback: () => void): void
}
