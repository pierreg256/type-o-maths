<script lang="ts">
  import { onMount } from 'svelte'
  import { EditorState } from '@codemirror/state'
  import { EditorView } from '@codemirror/view'
  import { editorExtensions } from './editor/setup'

  interface Props {
    onChange: (text: string) => void
    onScroll: () => void
  }
  let { onChange, onScroll }: Props = $props()

  let host: HTMLDivElement
  let view: EditorView | undefined

  function createState(doc: string): EditorState {
    return EditorState.create({ doc, extensions: editorExtensions({ onChange: (text) => onChange(text) }) })
  }

  /** Replaces the whole document (new file opened). Resets undo history. */
  export function setDocument(doc: string): void {
    view?.setState(createState(doc))
    view?.scrollDOM.scrollTo({ top: 0 })
  }

  export function focus(): void {
    view?.focus()
  }

  /** Fractional, 0-based source line at the top of the visible area. */
  export function topLine(): number {
    if (!view) return 0
    const scrollTop = view.scrollDOM.scrollTop
    const block = view.lineBlockAtHeight(scrollTop)
    const line = view.state.doc.lineAt(block.from).number - 1
    return line + Math.min(1, Math.max(0, (scrollTop - block.top) / Math.max(1, block.height)))
  }

  export function scrollToLine(line: number): void {
    if (!view) return
    const doc = view.state.doc
    const whole = Math.min(doc.lines, Math.max(1, Math.floor(line) + 1))
    const block = view.lineBlockAt(doc.line(whole).from)
    view.scrollDOM.scrollTop = block.top + (line - Math.floor(line)) * block.height
  }

  export function scroller(): HTMLElement | undefined {
    return view?.scrollDOM
  }

  export function lineCount(): number {
    return view?.state.doc.lines ?? 1
  }

  onMount(() => {
    view = new EditorView({ state: createState(''), parent: host })
    view.scrollDOM.addEventListener('scroll', () => onScroll(), { passive: true })
    return () => view?.destroy()
  })
</script>

<div class="editor" bind:this={host}></div>

<style>
  .editor {
    height: 100%;
    overflow: hidden;
  }
  .editor :global(.cm-editor) {
    height: 100%;
  }
</style>
