import markdownIt, { type Env, type MarkdownIt, type StateBlock, type StateInline } from 'markdown-it'
import { renderMath } from './math'
import { resolveMeta, splitFrontMatter, type ConfigError, type ConfigLayer, type DocumentMeta } from './frontmatter'
import { escapeHtml, runningHtml, titleBlockHtml } from './page'
import type { Decimal } from './physics'
import { useImages } from './images'
import { renderGraph } from './graph'

export interface RenderResult {
  /** Document body, including the title block. */
  html: string
  /** Running header and footer for the on-screen sheet ('' when empty). */
  headerHtml: string
  footerHtml: string
  meta: DocumentMeta
  /** Number of formulas that failed to render. */
  mathErrors: number
  /** References to unknown equation labels, and labels used twice. */
  refErrors: number
  /** Invalid YAML in the front matter or a typeomaths.yaml file. */
  configErrors: ConfigError[]
}

interface RenderEnv extends Env {
  mathErrors: number
  refErrors: number
  decimal: Decimal
  /** Equation label → number, filled before inline content is rendered. */
  equations: Record<string, number>
  /** Folder of the exercise, for relative image paths (null when unsaved). */
  baseDir: string | null
}

export interface RenderOptions {
  /** "Today" for `date: today` (tests). */
  today?: Date
  /** Path of the exercise file, to find its images. */
  documentPath?: string | null
}

function folderOf(path: string | null | undefined): string | null {
  if (!path) return null
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return cut > 0 ? path.slice(0, cut) : null
}

const DOLLAR = 0x24

function isWhitespace(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d
}

/**
 * Inline math: `$...$`, following Pandoc's rules so that prices like "5 $ and 10 $" are
 * not taken for math: the opening `$` must be followed by a non-space, the closing `$`
 * preceded by a non-space and not followed by a digit. `\$` is a literal dollar.
 */
function mathInline(state: StateInline, silent: boolean): boolean {
  const src = state.src
  const start = state.pos
  if (src.charCodeAt(start) !== DOLLAR) return false
  const first = src.charCodeAt(start + 1)
  if (Number.isNaN(first) || first === DOLLAR || isWhitespace(first)) return false

  let end = start + 1
  for (;;) {
    end = src.indexOf('$', end)
    if (end === -1 || end >= state.posMax) return false
    let backslashes = 0
    for (let p = end - 1; src.charCodeAt(p) === 0x5c; p--) backslashes++
    if (backslashes % 2 === 0) break
    end++
  }
  if (isWhitespace(src.charCodeAt(end - 1))) return false
  const after = src.charCodeAt(end + 1)
  if (after >= 0x30 && after <= 0x39) return false

  if (!silent) {
    const token = state.push('math_inline', 'math', 0)
    token.content = src.slice(start + 1, end)
    token.markup = '$'
  }
  state.pos = end + 1
  return true
}

/** Closing `$$`, optionally followed by an equation label: `$$ {#eq:newton}`. */
const CLOSING = /\$\$\s*(?:\{#(eq:[\w:.-]+)\}\s*)?$/

/** `@eq:newton` → the equation's number, "(1)". Not after a letter or digit (e-mail addresses). */
function equationRef(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== 0x40) return false
  if (state.pos > 0 && /\w/.test(state.src[state.pos - 1])) return false
  const match = /^@(eq:[\w:.-]*\w)/.exec(state.src.slice(state.pos, state.posMax))
  if (!match) return false
  if (!silent) {
    const token = state.push('eq_ref', '', 0)
    token.content = match[1]
  }
  state.pos += match[0].length
  return true
}

/**
 * Display math: a block starting with `$$` and ending with `$$`, on one line or several.
 * An unclosed `$$` (while typing) is left as plain text rather than swallowing the document.
 */
function mathBlock(state: StateBlock, startLine: number, endLine: number, silent: boolean): boolean {
  if (state.sCount[startLine] - state.blkIndent >= 4) return false
  const startPos = state.bMarks[startLine] + state.tShift[startLine]
  const firstLineEnd = state.eMarks[startLine]
  if (!state.src.startsWith('$$', startPos)) return false

  let firstLine = state.src.slice(startPos + 2, firstLineEnd)
  let lastLine = ''
  let line = startLine
  let closed = false
  let label: string | undefined

  const first = CLOSING.exec(firstLine)
  if (first) {
    firstLine = firstLine.slice(0, first.index)
    label = first[1]
    closed = true
  }
  while (!closed) {
    line++
    if (line >= endLine) break
    const pos = state.bMarks[line] + state.tShift[line]
    const max = state.eMarks[line]
    if (pos < max && state.sCount[line] < state.blkIndent) break
    const text = state.src.slice(pos, max)
    const end = CLOSING.exec(text)
    if (end) {
      lastLine = text.slice(0, end.index)
      label = end[1]
      closed = true
    }
  }
  if (!closed) return false
  if (silent) return true

  const middle = line > startLine + 1 ? state.getLines(startLine + 1, line, state.tShift[startLine], true) : ''
  const token = state.push('math_block', 'math', 0)
  token.block = true
  token.content = [firstLine, middle, lastLine].filter((part) => part.trim() !== '').join('\n')
  token.map = [startLine, line + 1]
  token.markup = '$$'
  token.meta = { label }
  state.line = line + 1
  return true
}

function createMarkdown(): MarkdownIt {
  const md = markdownIt({ html: false, linkify: true, typographer: false })

  md.inline.ruler.after('escape', 'math_inline', mathInline)
  md.inline.ruler.after('math_inline', 'eq_ref', equationRef)
  md.block.ruler.before('fence', 'math_block', mathBlock, {
    alt: ['paragraph', 'reference', 'blockquote', 'list']
  })

  md.renderer.rules.math_inline = (tokens, idx, _options, env) => {
    const result = renderMath(tokens[idx].content, false, { decimal: (env as RenderEnv).decimal })
    if (result.error) (env as RenderEnv).mathErrors++
    return result.html
  }
  md.renderer.rules.math_block = (tokens, idx, _options, env) => {
    const token = tokens[idx]
    const renderEnv = env as RenderEnv
    const { label, number, duplicate } = (token.meta ?? {}) as { label?: string; number?: number; duplicate?: boolean }
    const result = renderMath(token.content, true, {
      decimal: renderEnv.decimal,
      tag: number === undefined ? undefined : String(number)
    })
    if (result.error) renderEnv.mathErrors++
    const line = token.map ? ` data-line="${token.map[0]}"` : ''
    const id = label && !duplicate ? ` id="${escapeHtml(label)}"` : ''
    let note = ''
    if (duplicate) {
      renderEnv.refErrors++
      note = `<div class="ref-error">The label ${escapeHtml(label!)} is used by two equations.</div>`
    }
    return `<div class="math-display"${line}${id}>${result.html}</div>\n${note}`
  }

  md.renderer.rules.eq_ref = (tokens, idx, _options, env) => {
    const label = tokens[idx].content
    const number = (env as RenderEnv).equations[label]
    if (number === undefined) {
      ;(env as RenderEnv).refErrors++
      return `<span class="ref-error" title="No equation is labelled ${escapeHtml(label)}">(??)</span>`
    }
    return `<a class="eq-ref" href="#${escapeHtml(label)}">(${number})</a>`
  }

  // Number labelled equations in order, before inline content (and references) is parsed.
  md.core.ruler.after('block', 'equation_numbers', (state) => {
    const env = state.env as RenderEnv
    let count = 0
    for (const token of state.tokens) {
      const meta = token.type === 'math_block' ? (token.meta as { label?: string; number?: number; duplicate?: boolean } | null) : null
      const label = meta?.label
      if (!meta || !label) continue
      if (label in env.equations) {
        meta.duplicate = true
        continue
      }
      env.equations[label] = ++count
      meta.number = count
    }
  })

  useImages(md)

  // ```graph blocks are drawn; other fences stay code.
  const defaultFence = md.renderer.rules.fence!
  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    if (token.info.trim().toLowerCase() !== 'graph') return defaultFence(tokens, idx, options, env, self)
    const renderEnv = env as RenderEnv
    const result = renderGraph(token.content, renderEnv.decimal)
    if (result.error) renderEnv.mathErrors++
    const line = token.map ? ` data-line="${token.map[0]}"` : ''
    return `<div class="graph-block"${line}>${result.html}</div>\n`
  }

  // \newpage (or \pagebreak) alone on its line starts a new page.
  md.core.ruler.after('block', 'page_breaks', (state) => {
    const tokens = state.tokens
    for (let i = 0; i < tokens.length - 2; i++) {
      if (tokens[i].type !== 'paragraph_open' || tokens[i + 1].type !== 'inline') continue
      if (!/^\\(newpage|pagebreak|clearpage)$/.test(tokens[i + 1].content.trim())) continue
      const token = new state.Token('page_break', 'div', 0)
      token.block = true
      token.map = tokens[i].map
      tokens.splice(i, 3, token)
    }
  })
  md.renderer.rules.page_break = (tokens, idx) => {
    const map = tokens[idx].map
    return `<div class="page-break"${map ? ` data-line="${map[0]}"` : ''} aria-hidden="true"></div>\n`
  }

  // Tag every block with its source line, used to synchronise scrolling.
  md.core.ruler.push('source_lines', (state) => {
    for (const token of state.tokens) {
      if (token.block && token.map && token.nesting !== -1) {
        token.attrSet('data-line', String(token.map[0]))
      }
    }
  })

  return md
}

const md = createMarkdown()

/**
 * Renders a Type-o-maths Markdown document. `layers` are the `typeomaths.yaml` files that
 * apply to it, lowest priority first; the document's own front matter comes last. Never throws.
 */
export function renderDocument(source: string, layers: ConfigLayer[] = [], options: RenderOptions = {}): RenderResult {
  const { yaml, body } = splitFrontMatter(source)
  const allLayers = yaml === null ? layers : [...layers, { source: 'front matter', text: yaml }]
  const { meta, errors } = resolveMeta(allLayers, options.today)
  const env: RenderEnv = {
    mathErrors: 0,
    refErrors: 0,
    decimal: meta.decimal,
    equations: {},
    baseDir: folderOf(options.documentPath)
  }
  const html = titleBlockHtml(meta) + md.render(body, env)
  return {
    html,
    headerHtml: runningHtml(meta.header, meta, 'header'),
    footerHtml: runningHtml(meta.footer, meta, 'footer'),
    meta,
    mathErrors: env.mathErrors,
    refErrors: env.refErrors,
    configErrors: errors
  }
}
