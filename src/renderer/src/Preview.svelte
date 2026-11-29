<script lang="ts">
  import { onMount } from 'svelte'
  import morphdom from 'morphdom'
  import { collectAnchors, lineToOffset, offsetToLine, type Anchor } from './scrollSync'

  interface Props {
    html: string
    lineCount: number
    onScroll: () => void
    onRendered: () => void
  }
  let { html, lineCount, onScroll, onRendered }: Props = $props()

  let scrollerEl: HTMLDivElement
  let pageEl: HTMLElement
  let anchors: Anchor[] | null = null

  // Patch the DOM instead of replacing it: no flicker, images are not reloaded.
  $effect(() => {
    const next = html
    if (!pageEl) return
    morphdom(pageEl, `<article class="page">${next}</article>`, { childrenOnly: true })
    anchors = null
    onRendered()
  })

  function currentAnchors(): Anchor[] {
    anchors ??= collectAnchors(scrollerEl)
    return anchors
  }

  function maxScroll(): number {
    return scrollerEl.scrollHeight - scrollerEl.clientHeight
  }

  export function scrollToLine(line: number, atEnd: boolean): void {
    if (atEnd) {
      scrollerEl.scrollTop = maxScroll()
      return
    }
    scrollerEl.scrollTop = lineToOffset(currentAnchors(), line, lineCount, scrollerEl.scrollHeight)
  }

  export function topLine(): number {
    return offsetToLine(currentAnchors(), scrollerEl.scrollTop, lineCount, scrollerEl.scrollHeight)
  }

  export function scroller(): HTMLElement {
    return scrollerEl
  }

  onMount(() => {
    // Layout changes (window resize, fonts loading) move the anchors.
    const observer = new ResizeObserver(() => (anchors = null))
    observer.observe(pageEl)
    return () => observer.disconnect()
  })
</script>

<div class="preview" bind:this={scrollerEl} onscroll={onScroll}>
  <article class="page" bind:this={pageEl}></article>
</div>
