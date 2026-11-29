/**
 * Images in the rendered document: relative paths resolved next to the exercise, served
 * through the app's `tom-asset:` protocol; `{width=60%}` after an image; an image alone in
 * its paragraph becomes a centred figure with its alt text as caption.
 */
import type { MarkdownIt, StateCore, Token } from 'markdown-it'
import { escapeHtml } from './page'

export const ASSET_SCHEME = 'tom-asset'

/** URL under which the main process serves a local image file. */
export function assetUrl(absolutePath: string): string {
  return `${ASSET_SCHEME}://file/${encodeURIComponent(absolutePath)}`
}

/** Joins a relative Markdown path to the exercise's folder (`..` and `.` resolved). */
export function resolveRelative(baseDir: string, relative: string): string {
  const sep = baseDir.includes('\\') && !baseDir.includes('/') ? '\\' : '/'
  const parts = baseDir.split(/[\\/]/)
  for (const part of decodeURIComponentSafe(relative).split(/[\\/]/)) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (parts.length > 1) parts.pop()
    } else parts.push(part)
  }
  return parts.join(sep)
}

function decodeURIComponentSafe(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

function isRelative(src: string): boolean {
  return src !== '' && !/^[a-z][a-z0-9+.-]*:/i.test(src) && !src.startsWith('/') && !src.startsWith('\\')
}

const WIDTH = /^\{\s*width\s*=\s*(\d+(?:\.\d+)?)(%|cm|mm|px|em|in)?\s*\}/

export interface ImageEnv {
  /** Folder of the exercise, to resolve `images/…`. Null for an unsaved document. */
  baseDir: string | null
}

/** Reads `{width=…}` right after an image (removed from the text). */
function readWidths(state: StateCore): void {
  for (const block of state.tokens) {
    const children = block.type === 'inline' ? block.children : null
    if (!children) continue
    for (let i = 0; i < children.length - 1; i++) {
      const image = children[i]
      const next = children[i + 1]
      if (image.type !== 'image' || next.type !== 'text') continue
      const match = WIDTH.exec(next.content)
      if (!match) continue
      image.attrSet('style', `width: ${match[1]}${match[2] ?? '%'}`)
      next.content = next.content.slice(match[0].length)
    }
  }
}

function isAloneImage(token: Token | undefined): boolean {
  const children = token?.type === 'inline' ? (token.children ?? []) : []
  const meaningful = children.filter((child) => !(child.type === 'text' && child.content.trim() === '') && child.type !== 'softbreak')
  return meaningful.length === 1 && meaningful[0].type === 'image'
}

/** A paragraph holding only an image becomes `<figure>` (caption = alt text). */
function makeFigures(state: StateCore): void {
  const tokens = state.tokens
  for (let i = 0; i < tokens.length - 2; i++) {
    if (tokens[i].type !== 'paragraph_open' || !isAloneImage(tokens[i + 1])) continue
    if (tokens[i].hidden) continue // tight list items: leave as is
    tokens[i].tag = 'figure'
    tokens[i + 2].tag = 'figure'
    for (const child of tokens[i + 1].children ?? []) {
      if (child.type === 'image') child.meta = { ...(child.meta ?? {}), figure: true }
    }
  }
}

export function useImages(md: MarkdownIt): void {
  md.core.ruler.push('image_widths', readWidths)
  md.core.ruler.push('image_figures', makeFigures)

  md.renderer.rules.image = (tokens, idx, _options, env) => {
    const token = tokens[idx]
    const { baseDir } = (env ?? { baseDir: null }) as unknown as ImageEnv
    const src = String(token.attrGet('src') ?? '')
    const alt = token.children ? md.renderer.renderInlineAsText(token.children, md.options, env) : token.content
    const resolved = isRelative(src) && baseDir ? assetUrl(resolveRelative(baseDir, src)) : src
    const style = token.attrGet('style')?.toString()
    const title = token.attrGet('title')?.toString()
    const img =
      `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}"` +
      (style ? ` style="${escapeHtml(style)}"` : '') +
      (title ? ` title="${escapeHtml(title)}"` : '') +
      (isRelative(src) && !baseDir ? ' class="image-unsaved"' : '') +
      '>'
    if (token.meta?.figure && alt.trim()) return `${img}<figcaption>${escapeHtml(alt)}</figcaption>`
    return img
  }
}
