<script lang="ts">
  import { onMount } from 'svelte'
  import { renderDocument } from '@render/markdown'
  import type { ConfigError } from '@render/frontmatter'
  import { DEFAULT_PAPER, type Paper } from '@render/paper'
  import type { ConfigLayerData, LibraryState, MenuCommand, UpdateInfo } from '@shared/api'
  import Editor from './Editor.svelte'
  import Preview from './Preview.svelte'
  import Symbols from './Symbols.svelte'
  import Library from './Library.svelte'
  import QuickOpen from './QuickOpen.svelte'
  import UpdateDialog from './UpdateDialog.svelte'

  const AUTOSAVE_DELAY_MS = 1000
  const SCROLL_LOCK_MS = 150
  const RENDER_FALLBACK_MS = 50

  type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error'

  let editor: Editor
  let preview: Preview

  let content = ''
  let savedContent = ''
  let path = $state<string | null>(null)
  let status = $state<SaveStatus>('saved')
  let saveError = $state('')
  let html = $state('')
  let headerHtml = $state('')
  let footerHtml = $state('')
  let lang = $state('fr')
  let paper = $state<Paper>(DEFAULT_PAPER)
  /** From the `format:` setting: tidy the source on ⌘S, or only from Edit → Format Document. */
  let formatMode: 'on-save' | 'manual' = 'on-save'
  let configErrors = $state<ConfigError[]>([])
  let configLayers: ConfigLayerData[] = []
  let exporting = $state(false)
  let exportError = $state('')
  let exportedPath = $state('')
  let imageError = $state('')
  let exportReview = $state<HTMLDialogElement>()
  let mathErrors = $state(0)
  let refErrors = $state(0)
  let showSymbols = $state(readFlag('symbols'))
  let showLibrary = $state(readFlag('library', true))
  let showQuickOpen = $state(false)
  let library = $state<LibraryState>({ root: null, tree: null })
  let libraryPanel = $state<Library | undefined>()
  let update = $state<UpdateInfo | null>(null)
  let showUpdate = $state(false)
  let updateReceived = $state(0)
  let updateTotal = $state(0)
  let lineCount = $state(1)
  let ready = $state(false)

  let renderFrame = 0
  let renderTimer: ReturnType<typeof setTimeout> | undefined
  let autosaveTimer: ReturnType<typeof setTimeout> | undefined

  // Split ratio, remembered per machine.
  let split = $state(readSplit())
  let dragging = $state(false)

  function readFlag(key: string, fallback = false): boolean {
    try {
      const value = localStorage.getItem(key)
      return value === null ? fallback : value === '1'
    } catch {
      return fallback
    }
  }

  function writeFlag(key: string, value: boolean): void {
    try {
      localStorage.setItem(key, value ? '1' : '0')
    } catch {
      // Not remembered: fine.
    }
  }

  function toggleLibrary(): void {
    showLibrary = !showLibrary
    writeFlag('library', showLibrary)
  }

  async function chooseLibrary(): Promise<void> {
    const next = await window.api.chooseLibrary()
    if (!next) return
    library = next
    if (!showLibrary) toggleLibrary()
  }

  /** Opens an exercise from the library (after saving the current one). */
  async function openPath(target: string): Promise<void> {
    showQuickOpen = false
    if (target === path) {
      editor.focus()
      return
    }
    if (!(await settleChanges())) return
    try {
      load(await window.api.openPath(target))
    } catch (err) {
      saveError = err instanceof Error ? err.message : String(err)
    }
  }

  function isWithin(child: string, folder: string): boolean {
    return child === folder || child.startsWith(folder + '/') || child.startsWith(folder + '\\')
  }

  /** The open exercise (or its chapter) was renamed or moved. */
  function handleMoved(from: string, to: string): void {
    if (!path || !isWithin(path, from)) return
    path = to + path.slice(from.length)
    reportState()
    void refreshConfig()
  }

  /** The open exercise (or its chapter) went to the Trash: start a blank document. */
  function handleTrashed(trashed: string): void {
    if (!path || !isWithin(path, trashed)) return
    clearTimeout(autosaveTimer)
    load({ path: null, content: '' })
  }

  function toggleSymbols(): void {
    showSymbols = !showSymbols
    try {
      localStorage.setItem('symbols', showSymbols ? '1' : '0')
    } catch {
      // Not remembered: fine.
    }
    editor.focus()
  }

  function readSplit(): number {
    try {
      const value = Number(localStorage.getItem('split'))
      return value >= 0.2 && value <= 0.8 ? value : 0.5
    } catch {
      return 0.5
    }
  }

  const isMac = navigator.platform.startsWith('Mac')
  const shortcut = (mac: string, windows: string) => isMac ? mac : windows
  const fileName = $derived(path ? path.split(/[\\/]/).pop()! : 'Untitled')
  const statusLabel = $derived(
    status === 'saving'
      ? 'Saving…'
      : status === 'error'
        ? 'Not saved'
        : status === 'unsaved'
          ? path
            ? 'Edited'
            : shortcut('Not saved yet — press ⌘S', 'Not saved yet — press Ctrl+S')
          : path ? 'Saved' : 'Not saved yet'
  )

  function isDirty(): boolean {
    return content !== savedContent
  }

  function reportState(): void {
    window.api.setDocumentState({ path, dirty: isDirty() })
  }

  function render(): void {
    cancelAnimationFrame(renderFrame)
    clearTimeout(renderTimer)
    renderFrame = 0
    renderTimer = undefined
    const result = renderDocument(content, configLayers, { documentPath: path })
    html = result.html
    headerHtml = result.headerHtml
    footerHtml = result.footerHtml
    lang = result.meta.lang
    if (result.meta.paper.name !== paper.name) paper = result.meta.paper
    formatMode = result.meta.format
    configErrors = result.configErrors
    mathErrors = result.mathErrors
    refErrors = result.refErrors
    lineCount = editor.lineCount()
  }

  /**
   * Renders on the next frame. Chromium pauses animation frames while the window is in the
   * background, so a timer makes sure the preview still catches up.
   */
  function scheduleRender(): void {
    if (renderFrame || renderTimer) return
    renderFrame = requestAnimationFrame(render)
    renderTimer = setTimeout(render, RENDER_FALLBACK_MS)
  }

  /** Re-reads the typeomaths.yaml files that apply to the current document. */
  async function refreshConfig(): Promise<void> {
    const forPath = path
    const layers = await window.api.loadConfig(forPath)
    if (forPath !== path) return
    if (JSON.stringify(layers) === JSON.stringify(configLayers)) return
    configLayers = layers
    scheduleRender()
  }

  function remoteMessage(err: unknown): string {
    const text = err instanceof Error ? err.message : String(err)
    return text.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
  }

  /** Images are stored next to the exercise, so it must have a file first. */
  async function ensureSaved(): Promise<string | null> {
    if (path) return path
    imageError = ''
    if (!(await save())) {
      imageError = 'Save the exercise first: its images are stored next to it.'
      return null
    }
    return path
  }

  /** Pasted (screenshot) or dropped image files: copied into images/ and linked. */
  async function handleImages(files: File[], pos: number | null, pasted: boolean): Promise<void> {
    const target = await ensureSaved()
    if (!target) return
    const paths: string[] = []
    try {
      for (const file of files) {
        const bytes = new Uint8Array(await file.arrayBuffer())
        // A pasted screenshot has a generic name ("image.png"): name it after the exercise.
        paths.push(await window.api.saveImage(target, bytes, file.type, pasted ? null : file.name))
      }
      imageError = ''
    } catch (err) {
      imageError = remoteMessage(err)
    }
    editor.insertImages(paths, pos)
  }

  async function insertImageFromDialog(): Promise<void> {
    const target = await ensureSaved()
    if (!target) return
    try {
      editor.insertImages(await window.api.chooseImages(target), null)
      imageError = ''
    } catch (err) {
      imageError = remoteMessage(err)
    }
  }

  function reviewIssue(kind: 'math' | 'ref'): void {
    const issue = main.querySelector(kind === 'math' ? '.tom-doc .math-error' : '.tom-doc .ref-error')
    const line = issue?.closest('[data-line]') ?? issue?.previousElementSibling?.closest('[data-line]')
    if (line instanceof HTMLElement && line.dataset.line) editor.selectLine(Number(line.dataset.line))
    else editor.focus()
  }

  async function exportPdf(allowErrors = false): Promise<void> {
    if (exporting || exportReview?.open) return
    exporting = true
    exportError = ''
    try {
      await refreshConfig()
      const result = renderDocument(content, configLayers, { documentPath: path })
      if (!allowErrors && (result.mathErrors || result.refErrors)) {
        exportReview?.showModal()
        return
      }
      exportedPath = (await window.api.exportPdf(content, path)) ?? exportedPath
    } catch (err) {
      exportError = err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err)
    } finally {
      exporting = false
    }
  }

  function handleChange(text: string): void {
    const wasDirty = isDirty()
    content = text
    scheduleRender()
    if (isDirty() !== wasDirty) reportState()
    if (isDirty()) {
      status = 'unsaved'
      clearTimeout(autosaveTimer)
      if (path) autosaveTimer = setTimeout(() => void save(), AUTOSAVE_DELAY_MS)
    } else {
      status = 'saved'
    }
  }

  function load(doc: { path: string | null; content: string }, dirty = false): void {
    clearTimeout(autosaveTimer)
    path = doc.path
    content = doc.content
    savedContent = dirty ? '' : doc.content
    status = dirty ? 'unsaved' : 'saved'
    configLayers = []
    editor.setDocument(doc.content)
    scheduleRender()
    reportState()
    void refreshConfig()
    editor.focus()
  }

  /** Saves the current document. Returns false if the user cancelled or saving failed. */
  async function save(forceDialog = false): Promise<boolean> {
    clearTimeout(autosaveTimer)
    const snapshot = content
    try {
      if (!path || forceDialog) {
        const newPath = await window.api.saveFileAs(snapshot)
        if (!newPath) return false
        path = newPath
        void refreshConfig()
      } else {
        if (!isDirty()) return true
        status = 'saving'
        await window.api.saveFile(path, snapshot)
      }
      savedContent = snapshot
      status = isDirty() ? 'unsaved' : 'saved'
      saveError = ''
      reportState()
      return true
    } catch (err) {
      status = 'error'
      saveError = err instanceof Error ? err.message : String(err)
      return false
    }
  }

  /** Makes sure unsaved work is kept or explicitly discarded before replacing the document. */
  async function settleChanges(): Promise<boolean> {
    if (!isDirty()) return true
    if (path) return save()
    const choice = await window.api.confirmDiscard()
    if (choice === 'cancel') return false
    if (choice === 'save') return save()
    return true
  }

  async function handleMenu(command: MenuCommand): Promise<void> {
    switch (command) {
      case 'new':
        if (await settleChanges()) load({ path: null, content: '' })
        break
      case 'open': {
        if (!(await settleChanges())) return
        const doc = await window.api.openFile()
        if (doc) load(doc)
        break
      }
      case 'save':
        // ⌘S tidies the source first (unless format: manual); autosave never does.
        if (formatMode === 'on-save') editor.format()
        await save()
        break
      case 'format':
        editor.format()
        break
      case 'save-as':
        await save(true)
        break
      case 'export-pdf':
        await exportPdf()
        break
      case 'insert-inline-math':
        editor.insert('inline-math')
        break
      case 'insert-display-math':
        editor.insert('display-math')
        break
      case 'insert-graph':
        editor.insert('graph')
        break
      case 'insert-image':
        await insertImageFromDialog()
        break
      case 'insert-numbered-equation':
        editor.insert('numbered-equation')
        break
      case 'toggle-symbols':
        toggleSymbols()
        break
      case 'toggle-library':
        toggleLibrary()
        break
      case 'choose-library':
        await chooseLibrary()
        break
      case 'quick-open':
        showQuickOpen = !showQuickOpen
        break
    }
  }

  // ---- Scroll synchronisation -------------------------------------------------------
  let scrollDriver: 'editor' | 'preview' | null = null
  let scrollDriverUntil = 0

  function claimScroll(side: 'editor' | 'preview'): boolean {
    const now = performance.now()
    if (scrollDriver && scrollDriver !== side && now < scrollDriverUntil) return false
    scrollDriver = side
    scrollDriverUntil = now + SCROLL_LOCK_MS
    return true
  }

  function atEnd(el: HTMLElement | undefined): boolean {
    return !!el && el.scrollHeight - el.clientHeight - el.scrollTop < 2 && el.scrollTop > 0
  }

  function syncPreviewToEditor(): void {
    preview?.scrollToLine(editor.topLine(), atEnd(editor.scroller()))
  }

  function handleEditorScroll(): void {
    if (claimScroll('editor')) syncPreviewToEditor()
  }

  function handlePreviewScroll(): void {
    if (!claimScroll('preview')) return
    const scroller = preview.scroller()
    if (atEnd(scroller)) {
      const el = editor.scroller()
      if (el) el.scrollTop = el.scrollHeight
    } else {
      editor.scrollToLine(preview.topLine())
    }
  }

  function handleRendered(): void {
    // Keep the preview aligned with the editor when the content changes height.
    if (scrollDriver !== 'preview' || performance.now() >= scrollDriverUntil) {
      requestAnimationFrame(syncPreviewToEditor)
    }
  }

  // ---- Split resizing ---------------------------------------------------------------
  let main: HTMLElement

  function startDrag(event: PointerEvent): void {
    dragging = true
    ;(event.target as HTMLElement).setPointerCapture(event.pointerId)
  }

  function drag(event: PointerEvent): void {
    if (!dragging) return
    const rect = main.getBoundingClientRect()
    split = Math.min(0.8, Math.max(0.2, (event.clientX - rect.left) / rect.width))
  }

  function endDrag(): void {
    if (!dragging) return
    dragging = false
    storeSplit()
  }

  function storeSplit(): void {
    try {
      localStorage.setItem('split', String(split))
    } catch {
      // Storage unavailable: the ratio is simply not remembered.
    }
  }

  function resetSplit(): void {
    split = 0.5
    storeSplit()
  }

  onMount(() => {
    window.api.onMenuCommand((command) => void handleMenu(command))
    window.api.onLibraryChanged((state) => (library = state))
    window.api.onLibraryAction((action) => {
      if (!showLibrary) toggleLibrary()
      void libraryPanel?.startEditing(action)
    })
    window.api.onLibraryTrashed(handleTrashed)
    window.api.onLibraryOpen((target) => {
      if (!showLibrary) toggleLibrary()
      void openPath(target)
    })
    void window.api.getLibrary().then((state) => (library = state))
    window.api.onUpdateAvailable((info) => (update = info))
    window.api.onUpdateProgress((progress) => {
      updateReceived = progress.received
      updateTotal = progress.total
    })
    void window.api.currentUpdate().then((info) => {
      if (info) update = info
    })
    window.addEventListener('focus', () => void refreshConfig())
    window.api.onBeforeClose(async () => {
      if (await settleChanges()) window.api.closeConfirmed()
    })
    void window.api.loadInitial().then((doc) => {
      load(doc)
      ready = true
    })
  })
</script>

<div class="app" class:dragging>
  <div class="body">
  {#if showLibrary}
    <Library
      bind:this={libraryPanel}
      {library}
      onFind={() => (showQuickOpen = true)}
      currentPath={path}
      onOpen={(target) => void openPath(target)}
      onChoose={() => void chooseLibrary()}
      onMoved={handleMoved}
    />
  {/if}
  <main bind:this={main} style:--split={split}>
    <section class="pane source" aria-label="Markdown source">
      <div class="source-editor">
        <Editor bind:this={editor} onChange={handleChange} onScroll={handleEditorScroll} onImages={handleImages} />
      </div>
      {#if showSymbols}
        <Symbols onInsert={(entry) => editor.insertLatex(entry)} onClose={toggleSymbols} />
      {/if}
    </section>
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
    <div
      class="divider"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize panes"
      tabindex="0"
      aria-valuemin={20}
      aria-valuemax={80}
      aria-valuenow={Math.round(split * 100)}
      onkeydown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        split = event.key === 'Home' ? 0.2 : event.key === 'End' ? 0.8
          : Math.min(0.8, Math.max(0.2, split + (event.key === 'ArrowLeft' ? -0.05 : 0.05)))
        storeSplit()
      }}
      onpointerdown={startDrag}
      onpointermove={drag}
      onpointerup={endDrag}
      ondblclick={resetSplit}
    ></div>
    <section class="pane rendered" aria-label="Preview">
      <Preview
        bind:this={preview}
        {html}
        {headerHtml}
        {footerHtml}
        {lang}
        {paper}
        {configErrors}
        {lineCount} onScroll={handlePreviewScroll} onRendered={handleRendered} />
    </section>
  </main>
  </div>

  {#if showUpdate && update}
    <UpdateDialog
      {update}
      beforeInstall={settleChanges}
      received={updateReceived}
      total={updateTotal}
      onClose={() => {
        showUpdate = false
        editor.focus()
      }}
    />
  {/if}

  {#if showQuickOpen}
    <QuickOpen
      hasLibrary={library.root !== null}
      onOpen={(target) => void openPath(target)}
      onClose={() => {
        showQuickOpen = false
        editor.focus()
      }}
    />
  {/if}

  <dialog class="modal export-review" bind:this={exportReview} aria-labelledby="export-review-title">
    <h2 id="export-review-title">Check equations before exporting</h2>
    <p>The document contains a formula or equation reference that needs attention.</p>
    <div class="modal-actions">
      <button class="secondary" onclick={() => {
        exportReview?.close()
        reviewIssue(mathErrors ? 'math' : 'ref')
      }}>Review errors</button>
      <button class="primary" onclick={() => {
        exportReview?.close()
        void exportPdf(true)
      }}>Export anyway</button>
    </div>
  </dialog>
  {#if exportError || saveError || imageError || exportedPath}
    <div class="operation-feedback" role="status">
      {#if exportError}PDF export failed. {exportError}
      {:else if saveError}Save failed. {saveError}
      {:else if imageError}Image not inserted. {imageError}
      {:else}
        <span>PDF saved to {exportedPath}</span>
        <button class="bar-button" onclick={() => window.api.revealExportedPdf()}>Show in folder</button>
      {/if}
      <button class="bar-button" onclick={() => {
        if (exportError) exportError = ''
        else if (saveError) saveError = ''
        else if (imageError) imageError = ''
        else exportedPath = ''
      }}>Dismiss</button>
    </div>
  {/if}
  <footer class="statusbar" class:hidden={!ready}>
    <button
      class="bar-button"
      class:on={showLibrary}
      onclick={toggleLibrary}
      title={shortcut('Library (⌘⇧L)', 'Library (Ctrl+Shift+L)')}
      aria-label="Show or hide the library">Library</button
    >
    <span class="file" title={path ?? ''}>{fileName}</span>
    <span class="status status-{status}" title={saveError}>{statusLabel}</span>
    <span class="spacer"></span>
    {#if mathErrors > 0}
      <button class="bar-button errors" onclick={() => reviewIssue('math')}>{mathErrors} formula {mathErrors === 1 ? 'error' : 'errors'}</button>
    {/if}
    {#if refErrors > 0}
      <button class="bar-button errors" onclick={() => reviewIssue('ref')}>{refErrors} equation {refErrors === 1 ? 'reference' : 'references'} to fix</button>
    {/if}
    {#if update}
      <button class="bar-button update-button" onclick={() => (showUpdate = true)} title="A new version is available">
        Update to {update.version}
      </button>
    {/if}
    <button class="bar-button" class:on={showSymbols} onclick={toggleSymbols} title={shortcut('Symbols (⌘⇧P)', 'Symbols (Ctrl+Shift+P)')}>Symbols</button>
    <button class="bar-button export" onclick={() => void exportPdf()} disabled={exporting} title={shortcut('Export PDF (⌘E)', 'Export PDF (Ctrl+E)')}>
      {exporting ? 'Exporting…' : 'Export PDF'}
    </button>
  </footer>
</div>
