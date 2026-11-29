/**
 * Format Document: tidies the source of an exercise for readability without changing
 * what it renders to. Runs on ⌘S / Ctrl+S (unless `format: manual`) and from
 * Edit → Format Document; never while the student types.
 *
 * - Markdown: one blank line around headings, display formulas, code and graph blocks and
 *   figures (at the top level); at most one blank line in a row; ordered lists renumbered;
 *   no trailing spaces; one final newline.
 * - Maths: spaces around operators and after commas; display formulas indented by two
 *   spaces, plus two per open environment; `&` aligned in columns.
 * - Left as written: the settings block, code blocks, text, units, exponents and indices.
 */
import { formatLatexBlock, spaceLatex } from './latexFormat'

const FRONT_MATTER = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/
const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w-]*)/
const HEADING = /^#{1,6}\s/
const FIGURE = /^!\[[^\]]*\]\([^)]*\)(\{[^}]*\})?$/
const ORDERED = /^(\s*)(\d+)([.)])(\s+)(.*)$/
/** Closing `$$`, optionally followed by an equation label. */
const CLOSING = /\$\$\s*(\{#eq:[\w:.-]+\})?\s*$/

/** Formats the maths of one line of text: `$…$` outside inline code. */
function formatInlineMath(line: string): string {
  return line
    .split(/(`[^`]*`)/)
    .map((part) =>
      part.startsWith('`')
        ? part
        : part.replace(/(?<![\\$])\$(?![\s$])((?:\\.|[^$\\])+?)(?<!\s)\$(?!\d)/g, (_m, inner: string) => `$${spaceLatex(inner)}$`)
    )
    .join('')
}

/** Graph lines: "key: value", "name = value", ", " between items (quoted labels untouched). */
function formatGraphLine(line: string): string {
  const text = line.trim()
  if (text === '' || text.startsWith('#') || text.startsWith('%')) return text
  let out = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') quoted = !quoted
    if (!quoted && c === ',') {
      out = out.replace(/\s+$/, '') + ', '
      while (text[i + 1] === ' ') i++
      continue
    }
    out += c
  }
  const entry = /^([a-z]+)\s*:\s*(.*)$/.exec(out)
  if (entry) return `${entry[1]}: ${entry[2]}`.trimEnd()
  const constant = /^([A-Za-z_Ͱ-Ͽ][\wͰ-Ͽ]*)\s*=\s*(.+)$/.exec(out)
  if (constant) return `${constant[1]} = ${constant[2]}`.trimEnd()
  return out.trimEnd()
}

/** A run of lines that stays together (a formula, a code block) or a blank line. */
type Block = { kind: 'blank' } | { kind: 'group'; lines: string[]; spaced: boolean; topLevel: boolean }

/** Formats a whole document. Idempotent: formatting twice gives the same text. */
export function formatDocument(source: string): string {
  const eol = source.includes('\r\n') ? '\r\n' : '\n'
  const text = source.replace(/\r\n/g, '\n')
  const front = FRONT_MATTER.exec(text)
  const head = front ? front[0].replace(/\n?$/, '\n') : ''
  const lines = (front ? text.slice(front[0].length) : text).split('\n')

  // "Spaced" groups (headings, formulas, code, graphs, figures) want a blank line around them.
  const blocks: Block[] = []
  const push = (group: string[], spaced: boolean, topLevel: boolean) => {
    blocks.push({ kind: 'group', lines: group, spaced, topLevel })
  }

  // Ordered list counters, per indentation.
  const counters = new Map<number, number>()
  let i = 0
  while (i < lines.length) {
    const raw = lines[i].replace(/[ \t]+$/, '')
    const indent = /^\s*/.exec(raw)![0]
    const topLevel = indent === ''

    if (raw.trim() === '') {
      blocks.push({ kind: 'blank' })
      i++
      continue
    }

    // Code and graph blocks.
    const fence = FENCE.exec(raw)
    if (fence) {
      const marker = fence[2]
      const isGraph = fence[3].toLowerCase() === 'graph'
      const group = [raw]
      let j = i + 1
      while (j < lines.length && !lines[j].trim().startsWith(marker)) {
        group.push(isGraph ? (lines[j].trim() === '' ? '' : fence[1] + formatGraphLine(lines[j])) : lines[j])
        j++
      }
      if (j < lines.length) group.push(lines[j].replace(/[ \t]+$/, ''))
      push(group, true, topLevel)
      i = j + 1
      continue
    }

    // Display formulas.
    if (raw.trim().startsWith('$$')) {
      const afterOpen = raw.trim().slice(2)
      const single = CLOSING.exec(afterOpen)
      if (single && afterOpen.trim() !== '') {
        // $$ x $$ {#eq:a} on one line.
        const inner = afterOpen.slice(0, single.index).trim()
        if (inner !== '') {
          const label = single[1] ? ' ' + single[1] : ''
          push([`${indent}$$ ${spaceLatex(inner)} $$${label}`], true, topLevel)
          i++
          continue
        }
      }
      let j = i + 1
      const content = afterOpen.trim() ? [afterOpen] : []
      let closing: RegExpExecArray | null = null
      while (j < lines.length) {
        closing = CLOSING.exec(lines[j])
        if (closing) break
        content.push(lines[j])
        j++
      }
      if (!closing) {
        // Unclosed $$ (still being typed): leave as it is.
        push([raw], false, topLevel)
        i++
        continue
      }
      const lastContent = lines[j].slice(0, closing.index)
      if (lastContent.trim()) content.push(lastContent)
      const label = closing[1] ? ' ' + closing[1] : ''
      push([`${indent}$$`, ...formatLatexBlock(content, indent + '  '), `${indent}$$${label}`], true, topLevel)
      i = j + 1
      continue
    }

    // Ordered lists: renumber from the first number of the list.
    const item = ORDERED.exec(raw)
    if (item) {
      const level = item[1].length
      for (const key of [...counters.keys()]) if (key > level) counters.delete(key)
      const next = counters.has(level) ? counters.get(level)! + 1 : Number(item[2])
      counters.set(level, next)
      push([formatInlineMath(`${item[1]}${next}${item[3]}${item[4]}${item[5]}`)], false, topLevel)
      i++
      continue
    }
    // A line at the level of a list (or above) that is not an item ends the deeper lists.
    for (const key of [...counters.keys()]) if (key >= indent.length) counters.delete(key)

    const spaced = topLevel && (HEADING.test(raw) || FIGURE.test(raw.trim()))
    push([formatInlineMath(raw)], spaced, topLevel)
    i++
  }

  // Blank lines: around spaced top-level groups, at most one in a row, none at the ends.
  const out: string[] = []
  let previous: Block | null = null
  for (const block of blocks) {
    if (block.kind === 'blank') {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('')
      previous = block
      continue
    }
    const needsGap =
      previous?.kind === 'group' && block.topLevel && previous.topLevel && (block.spaced || previous.spaced)
    if (needsGap && out[out.length - 1] !== '') out.push('')
    out.push(...block.lines)
    previous = block
  }
  while (out.length > 0 && out[out.length - 1] === '') out.pop()
  const body = out.join('\n')
  return (head + body + '\n').replace(/\n/g, eol)
}

// ---- Minimal edits ------------------------------------------------------------------------

export interface TextChange {
  from: number
  to: number
  insert: string
}

/**
 * The smallest set of line replacements turning `before` into `after`, so that an editor
 * applying them keeps the cursor on the same text (a line-level LCS, then common prefix and
 * suffix inside changed lines).
 */
export function diffChanges(before: string, after: string): TextChange[] {
  if (before === after) return []
  const a = before.split('\n')
  const b = after.split('\n')
  // Trim common lines at both ends, then LCS on the middle.
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const midA = a.slice(start, endA)
  const midB = b.slice(start, endB)
  const n = midA.length
  const m = midB.length
  const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let x = n - 1; x >= 0; x--) {
    for (let y = m - 1; y >= 0; y--) {
      lcs[x][y] = midA[x] === midB[y] ? lcs[x + 1][y + 1] + 1 : Math.max(lcs[x + 1][y], lcs[x][y + 1])
    }
  }

  // Offsets of each line of `before`.
  const offsets: number[] = []
  let offset = 0
  for (const line of a) {
    offsets.push(offset)
    offset += line.length + 1
  }
  const lineStart = (index: number) => (index < offsets.length ? offsets[index] : before.length + 1)

  const changes: TextChange[] = []
  const lineEnd = (index: number) => lineStart(index) + a[index].length

  /** One line changed: replace only the part that differs (keeps the cursor on its text). */
  const editLine = (index: number, newLine: string) => {
    const oldLine = a[index]
    if (oldLine === newLine) return
    let p = 0
    while (p < oldLine.length && p < newLine.length && oldLine[p] === newLine[p]) p++
    let q = 0
    while (q < oldLine.length - p && q < newLine.length - p && oldLine[oldLine.length - 1 - q] === newLine[newLine.length - 1 - q]) q++
    changes.push({ from: lineStart(index) + p, to: lineEnd(index) - q, insert: newLine.slice(p, newLine.length - q) })
  }
  const insertLines = (beforeLine: number, inserted: string[]) => {
    if (inserted.length === 0) return
    if (beforeLine < a.length) changes.push({ from: lineStart(beforeLine), to: lineStart(beforeLine), insert: inserted.join('\n') + '\n' })
    else changes.push({ from: before.length, to: before.length, insert: '\n' + inserted.join('\n') })
  }
  const deleteLine = (index: number) => {
    if (index + 1 < a.length) changes.push({ from: lineStart(index), to: lineStart(index + 1), insert: '' })
    else changes.push({ from: Math.max(0, lineStart(index) - 1), to: lineEnd(index), insert: '' })
  }

  /**
   * A hunk of differing lines: pair the lines whose text is the same once spaces are ignored
   * (formatting mostly moves spaces), edit those in place, insert or delete the others.
   */
  const hunk = (oldLines: number[], newLines: string[], atLine: number) => {
    if (oldLines.length === 1 && newLines.length === 1) {
      editLine(oldLines[0], newLines[0])
      return
    }
    const key = (line: string) => line.replace(/\s+/g, '')
    const p = oldLines.length
    const q = newLines.length
    const table: Uint32Array[] = Array.from({ length: p + 1 }, () => new Uint32Array(q + 1))
    for (let u = p - 1; u >= 0; u--) {
      for (let v = q - 1; v >= 0; v--) {
        table[u][v] = key(a[oldLines[u]]) === key(newLines[v]) ? table[u + 1][v + 1] + 1 : Math.max(table[u + 1][v], table[u][v + 1])
      }
    }
    let u = 0
    let v = 0
    let pending: string[] = []
    while (u < p || v < q) {
      if (u < p && v < q && key(a[oldLines[u]]) === key(newLines[v])) {
        insertLines(oldLines[u], pending)
        pending = []
        editLine(oldLines[u], newLines[v])
        u++
        v++
      } else if (v < q && (u === p || table[u][v + 1] >= table[u + 1][v])) {
        pending.push(newLines[v++])
      } else {
        deleteLine(oldLines[u++])
      }
    }
    insertLines(atLine, pending)
  }

  let x = 0
  let y = 0
  let pendingA: number[] = []
  let pendingB: string[] = []
  const flush = (atLine: number) => {
    if (pendingA.length > 0 || pendingB.length > 0) hunk(pendingA, pendingB, atLine)
    pendingA = []
    pendingB = []
  }
  while (x < n || y < m) {
    if (x < n && y < m && midA[x] === midB[y]) {
      flush(start + x)
      x++
      y++
    } else if (y < m && (x === n || lcs[x][y + 1] >= lcs[x + 1][y])) {
      pendingB.push(midB[y++])
    } else {
      pendingA.push(start + x++)
    }
  }
  flush(start + x)
  return changes.sort((c1, c2) => c1.from - c2.from || c1.to - c2.to)
}

/** Applies changes (sorted, non-overlapping, in `before` offsets). */
export function applyChanges(before: string, changes: TextChange[]): string {
  let out = ''
  let last = 0
  for (const change of changes) {
    out += before.slice(last, change.from) + change.insert
    last = change.to
  }
  return out + before.slice(last)
}
