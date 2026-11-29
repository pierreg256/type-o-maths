import markdownIt, { type Env, type MarkdownIt, type StateBlock, type StateInline } from 'markdown-it'
import { renderMath } from './math'

export interface RenderResult {
  html: string
  /** Number of formulas that failed to render. */
  mathErrors: number
}

interface RenderEnv extends Env {
  mathErrors: number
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

  if (firstLine.trim().endsWith('$$')) {
    firstLine = firstLine.trim().slice(0, -2)
    closed = true
  }
  while (!closed) {
    line++
    if (line >= endLine) break
    const pos = state.bMarks[line] + state.tShift[line]
    const max = state.eMarks[line]
    if (pos < max && state.sCount[line] < state.blkIndent) break
    const text = state.src.slice(pos, max).trim()
    if (text.endsWith('$$')) {
      lastLine = text.slice(0, -2)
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
  state.line = line + 1
  return true
}

/** YAML front matter: replaced by blank lines so source line numbers stay aligned. */
const FRONT_MATTER = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/

function blankFrontMatter(source: string): { body: string; hasFrontMatter: boolean } {
  const match = FRONT_MATTER.exec(source)
  if (!match) return { body: source, hasFrontMatter: false }
  const blank = match[0].replace(/[^\n]/g, '')
  return { body: blank + source.slice(match[0].length), hasFrontMatter: true }
}

function createMarkdown(): MarkdownIt {
  const md = markdownIt({ html: false, linkify: true, typographer: false })

  md.inline.ruler.after('escape', 'math_inline', mathInline)
  md.block.ruler.before('fence', 'math_block', mathBlock, {
    alt: ['paragraph', 'reference', 'blockquote', 'list']
  })

  md.renderer.rules.math_inline = (tokens, idx, _options, env) => {
    const result = renderMath(tokens[idx].content, false)
    if (result.error) (env as RenderEnv).mathErrors++
    return result.html
  }
  md.renderer.rules.math_block = (tokens, idx, _options, env) => {
    const token = tokens[idx]
    const result = renderMath(token.content, true)
    if (result.error) (env as RenderEnv).mathErrors++
    const line = token.map ? ` data-line="${token.map[0]}"` : ''
    return `<div class="math-display"${line}>${result.html}</div>\n`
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

/** Renders a Type-o-maths Markdown document to HTML. Never throws. */
export function renderDocument(source: string): RenderResult {
  const env: RenderEnv = { mathErrors: 0 }
  const { body } = blankFrontMatter(source)
  const html = md.render(body, env)
  return { html, mathErrors: env.mathErrors }
}
