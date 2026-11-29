/** A rendered block and the source line it comes from, used to map scroll positions. */
export interface Anchor {
  line: number
  top: number
}

/**
 * Collects `[data-line]` elements of the preview with their offset inside the scroller.
 * Keeps only anchors whose line and offset both increase, so interpolation is monotonic.
 */
export function collectAnchors(scroller: HTMLElement): Anchor[] {
  const base = scroller.getBoundingClientRect().top - scroller.scrollTop
  const anchors: Anchor[] = [{ line: 0, top: 0 }]
  for (const el of scroller.querySelectorAll<HTMLElement>('[data-line]')) {
    const line = Number(el.dataset.line)
    const top = el.getBoundingClientRect().top - base
    const last = anchors[anchors.length - 1]
    if (line > last.line && top > last.top) anchors.push({ line, top })
  }
  return anchors
}

/** Preview offset for a (fractional) source line. */
export function lineToOffset(anchors: Anchor[], line: number, endLine: number, endTop: number): number {
  const points = [...anchors, { line: endLine, top: endTop }]
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    if (line < b.line) return a.top + ((line - a.line) / (b.line - a.line)) * (b.top - a.top)
  }
  return endTop
}

/** Source line (fractional) for a preview offset. */
export function offsetToLine(anchors: Anchor[], offset: number, endLine: number, endTop: number): number {
  const points = [...anchors, { line: endLine, top: endTop }]
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    if (offset < b.top) return a.line + ((offset - a.top) / (b.top - a.top)) * (b.line - a.line)
  }
  return endLine
}
