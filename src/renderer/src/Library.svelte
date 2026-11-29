<script lang="ts">
  import { tick } from 'svelte'
  import type { LibraryAction, LibraryNode, LibraryState } from '@shared/api'

  interface Props {
    library: LibraryState
    currentPath: string | null
    onOpen: (path: string) => void
    onChoose: () => void
    onFind: () => void
    /** A chapter or exercise was renamed or moved: `from` is now `to`. */
    onMoved: (from: string, to: string) => void
  }
  let { library, currentPath, onOpen, onChoose, onFind, onMoved }: Props = $props()

  type Editing = { mode: LibraryAction['action']; path: string }

  let expanded = $state(new Set<string>())
  let editing = $state<Editing | null>(null)
  let draft = $state('')
  let draftError = $state('')
  let message = $state('')
  let dropTarget = $state<string | null>(null)
  let input = $state<HTMLInputElement | undefined>()
  let messageTimer: ReturnType<typeof setTimeout> | undefined
  let moveDialog = $state<HTMLDialogElement>()
  let destination = $state('')
  let moving = $state(false)
  let moveError = $state('')
  let loadedRoot: string | null = null

  const sep = $derived(library.root?.includes('\\') ? '\\' : '/')

  function parentOf(path: string): string {
    return path.slice(0, path.lastIndexOf(sep))
  }

  function isWithin(path: string, folder: string): boolean {
    return path === folder || path.startsWith(folder + sep)
  }

  // ---- Expanded chapters, remembered per library ------------------------------------
  function storageKey(): string {
    return `library-expanded:${library.root}`
  }

  function saveExpanded(): void {
    try {
      localStorage.setItem(storageKey(), JSON.stringify([...expanded]))
    } catch {
      // Not remembered: fine.
    }
  }

  $effect(() => {
    if (library.root === loadedRoot) return
    loadedRoot = library.root
    try {
      expanded = new Set(JSON.parse(localStorage.getItem(storageKey()) ?? '[]') as string[])
    } catch {
      expanded = new Set()
    }
  })

  // The chapter of the open exercise is always unfolded.
  $effect(() => {
    const root = library.root
    if (!root || !currentPath || !isWithin(currentPath, root)) return
    let folder = parentOf(currentPath)
    const next = new Set(expanded)
    while (folder.length > root.length) {
      next.add(folder)
      folder = parentOf(folder)
    }
    if (next.size !== expanded.size) {
      expanded = next
      saveExpanded()
    }
  })

  function toggle(path: string): void {
    const next = new Set(expanded)
    if (next.has(path)) next.delete(path)
    else next.add(path)
    expanded = next
    saveExpanded()
  }

  function expand(path: string): void {
    if (expanded.has(path)) return
    expanded = new Set(expanded).add(path)
    saveExpanded()
  }

  // ---- Rows ---------------------------------------------------------------------------
  type Row =
    | { type: 'node'; node: LibraryNode; depth: number }
    | { type: 'draft'; mode: 'new-exercise' | 'new-chapter'; depth: number }

  const rows = $derived.by(() => {
    const out: Row[] = []
    const walk = (nodes: LibraryNode[], folder: string, depth: number) => {
      if (editing && editing.mode !== 'rename' && editing.path === folder) {
        out.push({ type: 'draft', mode: editing.mode, depth })
      }
      for (const node of nodes) {
        out.push({ type: 'node', node, depth })
        if (node.kind === 'folder' && expanded.has(node.path)) walk(node.children ?? [], node.path, depth + 1)
      }
    }
    if (library.tree) walk(library.tree.children ?? [], library.tree.path, 0)
    return out
  })

  // ---- Inline editing (new exercise, new chapter, rename) -----------------------------
  /** Folder where "New Exercise" goes: the open exercise's chapter, or the library root. */
  function defaultFolder(): string {
    const root = library.root!
    return currentPath && isWithin(currentPath, root) ? parentOf(currentPath) : root
  }

  export async function startEditing(action: LibraryAction | { action: 'new-exercise' | 'new-chapter'; path?: string }) {
    if (!library.root) return
    const path = action.path ?? defaultFolder()
    if (action.action !== 'rename' && path !== library.root) expand(path)
    editing = { mode: action.action, path }
    draft = action.action === 'rename' ? nameOf(path) : ''
    draftError = ''
    await tick()
    input?.focus()
    input?.select()
  }

  function nameOf(path: string): string {
    return path.slice(path.lastIndexOf(sep) + 1).replace(/\.(md|markdown)$/i, '')
  }

  async function commit(): Promise<void> {
    if (!editing) return
    const { mode, path } = editing
    if (mode === 'rename' && draft.trim() === nameOf(path)) {
      editing = null
      return
    }
    try {
      if (mode === 'new-exercise') {
        const created = await window.api.createExercise(path, draft)
        editing = null
        onOpen(created)
      } else if (mode === 'new-chapter') {
        const created = await window.api.createChapter(path, draft)
        editing = null
        expand(created)
      } else {
        const renamed = await window.api.renameEntry(path, draft)
        editing = null
        renameExpanded(path, renamed)
        onMoved(path, renamed)
      }
    } catch (err) {
      draftError = errorText(err)
      input?.focus()
    }
  }

  function cancel(): void {
    editing = null
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault()
      void commit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      cancel()
    }
  }

  function errorText(err: unknown): string {
    const text = err instanceof Error ? err.message : String(err)
    return text.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
  }

  function showMessage(text: string): void {
    message = text
    clearTimeout(messageTimer)
    messageTimer = setTimeout(() => (message = ''), 5000)
  }

  function renameExpanded(from: string, to: string): void {
    const next = new Set<string>()
    for (const path of expanded) next.add(isWithin(path, from) ? to + path.slice(from.length) : path)
    expanded = next
    saveExpanded()
  }

  // ---- Drag and drop ------------------------------------------------------------------
  const DRAG_TYPE = 'application/x-tom-path'

  function onDragStart(event: DragEvent, node: LibraryNode): void {
    event.dataTransfer?.setData(DRAG_TYPE, node.path)
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
  }

  function onDragOver(event: DragEvent, folder: string): void {
    if (!event.dataTransfer?.types.includes(DRAG_TYPE)) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'move'
    dropTarget = folder
  }

  function chapters(node: LibraryNode, prefix = ''): { path: string; label: string }[] {
    if (node.kind !== 'folder') return []
    const label = prefix + node.name
    return [{ path: node.path, label }, ...(node.children ?? []).flatMap((child) => chapters(child, label + ' / '))]
  }

  async function moveCurrent(): Promise<void> {
    if (!currentPath || !destination || moving) return
    moving = true
    const from = currentPath
    try {
      await moveEntry(from, destination)
      moveDialog?.close()
    } catch (err) {
      moveError = errorText(err)
    } finally {
      moving = false
    }
  }

  async function moveEntry(from: string, folder: string): Promise<void> {
    const to = await window.api.moveEntry(from, folder)
    expand(folder)
    renameExpanded(from, to)
    onMoved(from, to)
  }

  async function onDrop(event: DragEvent, folder: string): Promise<void> {
    const from = event.dataTransfer?.getData(DRAG_TYPE)
    dropTarget = null
    if (!from) return
    event.preventDefault()
    event.stopPropagation()
    if (parentOf(from) === folder) return
    try {
      await moveEntry(from, folder)
    } catch (err) {
      showMessage(errorText(err))
    }
  }

  function menu(event: MouseEvent, path: string, kind: 'folder' | 'file' | 'root'): void {
    event.preventDefault()
    event.stopPropagation()
    window.api.showLibraryMenu(path, kind)
  }
</script>

<aside class="library" aria-label="Library">
  {#if !library.root || !library.tree}
    <div class="library-empty">
      <p><strong>Library</strong></p>
      <p>Choose a folder when you’re ready to organize your exercises by chapter.</p>
      <button class="primary" onclick={onChoose}>Choose Library Folder…</button>
      <p class="library-or">New to Type-o-maths?</p>
      <button class="bar-button" onclick={() => void window.api.openGettingStarted()}>Open the Getting Started library</button>
    </div>
  {:else}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <header
      class="library-header"
      class:drop={dropTarget === library.root}
      oncontextmenu={(e) => menu(e, library.root!, 'root')}
      ondragover={(e) => onDragOver(e, library.root!)}
      ondragleave={() => (dropTarget = null)}
      ondrop={(e) => onDrop(e, library.root!)}
    >
      <span class="library-name" title={library.root}>{library.tree.name}</span>
      <button
        class="icon"
        title="New exercise"
        aria-label="New exercise"
        onclick={() => startEditing({ action: 'new-exercise' })}>+</button
      >
      <button
        class="icon"
        title="New chapter"
        aria-label="New chapter"
        onclick={() => startEditing({ action: 'new-chapter' })}
      >
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"
          ><path
            d="M1.5 4.5v8h13v-7h-6l-1.5-1.5h-5.5zM8 7.5v4M6 9.5h4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.2"
          /></svg
        >
      </button>
    </header>
    <div class="library-tools">
      <button class="bar-button" onclick={onFind}>Find Exercise…</button>
      {#if currentPath && isWithin(currentPath, library.root)}
        <button class="bar-button" onclick={() => {
          destination = ''
          moveError = ''
          moveDialog?.showModal()
        }}>Move to chapter…</button>
      {/if}
    </div>
    <dialog class="modal export-review" bind:this={moveDialog} aria-labelledby="move-title">
      <h2 id="move-title">Move exercise</h2>
      <label for="chapter-destination">Destination chapter</label>
      <select id="chapter-destination" bind:value={destination}>
        <option value="">Choose a chapter</option>
        {#each chapters(library.tree).filter((chapter) => !currentPath || chapter.path !== parentOf(currentPath)) as chapter (chapter.path)}
          <option value={chapter.path}>{chapter.label}</option>
        {/each}
      </select>
      {#if moveError}<p class="errors" role="alert">{moveError}</p>{/if}
      <div class="modal-actions">
        <button class="secondary" disabled={moving} onclick={() => moveDialog?.close()}>Cancel</button>
        <button class="primary" disabled={!destination || moving} onclick={moveCurrent}>Move</button>
      </div>
    </dialog>

    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="library-tree"
      role="tree"
      tabindex="-1"
      oncontextmenu={(e) => menu(e, library.root!, 'root')}
      ondragover={(e) => onDragOver(e, library.root!)}
      ondrop={(e) => onDrop(e, library.root!)}
    >
      {#each rows as row, i (row.type === 'node' ? row.node.path : `draft-${i}`)}
        {#if row.type === 'draft'}
          <div class="row editing" style:--depth={row.depth}>
            <span class="twisty"></span>
            <input
              bind:this={input}
              bind:value={draft}
              onkeydown={onKey}
              onblur={cancel}
              placeholder={row.mode === 'new-exercise' ? 'Exercise name' : 'Chapter name'}
              aria-label={row.mode === 'new-exercise' ? 'New exercise name' : 'New chapter name'}
            />
          </div>
          {#if draftError}<div class="row-error" style:--depth={row.depth}>{draftError}</div>{/if}
        {:else}
          {@const node = row.node}
          {@const renaming = editing?.mode === 'rename' && editing.path === node.path}
          <div
            class="row {node.kind}"
            class:active={node.path === currentPath}
            class:drop={dropTarget === node.path}
            style:--depth={row.depth}
            role="treeitem"
            aria-selected={node.path === currentPath}
            aria-expanded={node.kind === 'folder' ? expanded.has(node.path) : undefined}
            tabindex="0"
            draggable={!renaming}
            title={node.title ? node.title + ' — ' + node.name : node.name}
            onclick={() => (node.kind === 'folder' ? toggle(node.path) : onOpen(node.path))}
            onkeydown={(e) => {
              if (e.key === 'Enter' && !renaming) node.kind === 'folder' ? toggle(node.path) : onOpen(node.path)
              if (e.key === 'F2') startEditing({ action: 'rename', path: node.path })
            }}
            oncontextmenu={(e) => menu(e, node.path, node.kind)}
            ondragstart={(e) => onDragStart(e, node)}
            ondragend={() => (dropTarget = null)}
            ondragover={(e) => onDragOver(e, node.kind === 'folder' ? node.path : parentOf(node.path))}
            ondrop={(e) => onDrop(e, node.kind === 'folder' ? node.path : parentOf(node.path))}
          >
            <span class="twisty">{node.kind === 'folder' ? (expanded.has(node.path) ? '▾' : '▸') : ''}</span>
            {#if renaming}
              <input
                bind:this={input}
                bind:value={draft}
                onkeydown={onKey}
                onblur={cancel}
                onclick={(e) => e.stopPropagation()}
                aria-label="New name"
              />
            {:else}
              <span class="label" aria-label={node.title ? node.title + ' — ' + node.name : undefined}>{node.title ?? node.name}</span>
            {/if}
          </div>
          {#if renaming && draftError}<div class="row-error" style:--depth={row.depth}>{draftError}</div>{/if}
        {/if}
      {/each}
      {#if rows.length === 0}
        <div class="library-hint">
          No exercises yet. Use <strong>+</strong> above to create one, or right-click for more.
        </div>
      {/if}
    </div>
    {#if message}<div class="library-message" role="alert">{message}</div>{/if}
  {/if}
</aside>
