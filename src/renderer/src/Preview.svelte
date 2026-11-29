<script lang="ts">
  import { onMount } from 'svelte'
  import morphdom from 'morphdom'
  import type { Paper } from '@render/paper'
  import type { ConfigError } from '@render/frontmatter'
  import { collectAnchors, lineToOffset, offsetToLine, type Anchor } from './scrollSync'

  interface Props {
    html: string
    headerHtml: string
    footerHtml: string
    lang: string
    paper: Paper
    configErrors: ConfigError[]
    lineCount: number
    onScroll: () => void
    onRendered: () => void
  }
  let { html, headerHtml, footerHtml, lang, paper, configErrors, lineCount, onScroll, onRendered }: Props = $props()

  let scrollerEl: HTMLDivElement
  let pageEl: HTMLElement
  let zoom = $state(1)
  let anchors: Anchor[] | null = null
  let pages = $state(1)

  const PX_PER_MM = 96 / 25.4
  const contentHeightPx = $derived((paper.heightMm - paper.marginTopMm - paper.marginBottomMm) * PX_PER_MM)

  // A different paper changes the sheet's width and the page count.
  $effect(() => {
    void paper
    if (!scrollerEl) return
    fitWidth()
    measure()
  })

  // Patch the DOM instead of replacing it: no flicker, images are not reloaded.
  $effect(() => {
    const next = html
    if (!pageEl) return
    morphdom(pageEl, `<article class="tom-doc">${next}</article>`, { childrenOnly: true })
    anchors = null
    measure()
    onRendered()
  })

  /** Estimated page count, shown by {pages} in the on-screen header and footer. */
  function measure(): void {
    const height = pageEl.getBoundingClientRect().height / zoom
    pages = Math.max(1, Math.ceil((height - 1) / contentHeightPx))
  }

  // The footer shown under the last line of the sheet is the last page's footer.
  function counters(markup: string, page: number): string {
    return markup
      .replace(/(<span class="tom-counter-page">)\d+/g, `$1${page}`)
      .replace(/(<span class="tom-counter-pages">)\d+/g, `$1${pages}`)
  }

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

  /** Scales the sheet down when the pane is narrower than the page. */
  function fitWidth(): void {
    const style = getComputedStyle(scrollerEl)
    const available = scrollerEl.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    const next = Math.min(1, available / (paper.widthMm * PX_PER_MM))
    if (Math.abs(next - zoom) > 0.001) {
      zoom = next
      anchors = null
    }
  }

  onMount(() => {
    const paneObserver = new ResizeObserver(fitWidth)
    paneObserver.observe(scrollerEl)
    // Layout changes (window resize, fonts loading) move the anchors.
    const observer = new ResizeObserver(() => {
      anchors = null
      measure()
      // Re-align with the editor: blocks moved (fonts, formulas or images finished loading).
      onRendered()
    })
    observer.observe(pageEl)
    return () => {
      observer.disconnect()
      paneObserver.disconnect()
    }
  })
</script>

<div class="preview" bind:this={scrollerEl} onscroll={onScroll}>
  <div
    class="sheet"
    {lang}
    style:zoom
    style:width="{paper.widthMm}mm"
    style:min-height="{paper.heightMm}mm"
    style:--margin-top="{paper.marginTopMm}mm"
    style:--margin-bottom="{paper.marginBottomMm}mm"
    style:--margin-side="{paper.marginSideMm}mm"
  >
    {@html counters(headerHtml, 1)}
    {#each configErrors as error (error.source + error.message)}
      <div class="config-error">Invalid settings in {error.source}: {error.message}</div>
    {/each}
    <article class="tom-doc" bind:this={pageEl}></article>
    {@html counters(footerHtml, pages)}
  </div>
</div>
