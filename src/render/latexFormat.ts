/**
 * Tidies the LaTeX source of formulas for readability, without changing how they render:
 * spaces around operators and after commas, environments indented, `&` columns aligned.
 * KaTeX ignores spaces in maths, so none of this changes the result.
 */

/** Relations and binary operators that get one space on each side. */
const OPERATOR_COMMANDS = new Set([
  'leq', 'geq', 'le', 'ge', 'neq', 'ne', 'approx', 'simeq', 'sim', 'propto', 'equiv', 'to', 'rightarrow',
  'leftarrow', 'Rightarrow', 'Leftarrow', 'Leftrightarrow', 'leftrightarrow', 'iff', 'implies', 'mapsto',
  'pm', 'mp', 'times', 'cdot', 'div', 'wedge', 'in', 'notin', 'subset', 'subseteq', 'll', 'gg', 'perp',
  'parallel', 'triangleq', 'rightleftharpoons'
])

/** Commands whose brace arguments are copied as they are (text, units, labels…). */
const VERBATIM_ARGS: Record<string, number> = {
  text: 1, textbf: 1, textit: 1, mathrm: 1, operatorname: 1, SI: 2, num: 1, unit: 1, label: 1, tag: 1,
  begin: 1, end: 1, href: 2, url: 1
}

/** Characters after which a + or - is a sign, not an operation. */
const UNARY_CONTEXT = /[([{=,&<>^_+\-]$|\\(?:\\|[a-zA-Z]+)$|^$/

/** Reads a balanced {…} group starting at `i` (which is `{`). Returns its end (exclusive). */
function groupEnd(src: string, i: number): number {
  let depth = 0
  for (let j = i; j < src.length; j++) {
    const c = src[j]
    if (c === '\\') {
      j++
      continue
    }
    if (c === '{') depth++
    else if (c === '}' && --depth === 0) return j + 1
  }
  return src.length
}

/** Index after spaces from `i`. */
function skipSpaces(src: string, i: number): number {
  while (src[i] === ' ' || src[i] === '\t') i++
  return i
}

/**
 * Normalises spacing inside one line of LaTeX: one space around = + - < > and relation
 * commands (not around signs), one space after commas, single spaces elsewhere. Text,
 * units, exponents and indices are left exactly as typed.
 */
export function spaceLatex(src: string): string {
  let out = ''
  // Text, units, exponents… copied as written; kept apart from the final clean-up.
  const kept: string[] = []
  const keep = (text: string) => {
    kept.push(text)
    return `\u0000${kept.length - 1}\u0000`
  }
  let i = 0
  const trimEnd = () => {
    out = out.replace(/[ \t]+$/, '')
  }
  const binary = (op: string) => {
    trimEnd()
    out += (out === '' ? '' : ' ') + op + ' '
  }

  while (i < src.length) {
    const c = src[i]

    if (c === '\\') {
      const name = /^\\([a-zA-Z]+|.)/.exec(src.slice(i))![1]
      const command = '\\' + name
      i += command.length
      if (OPERATOR_COMMANDS.has(name)) {
        // \pm or \cdot used as a sign: keep it attached (e.g. "x = \pm 2" stays spaced, "^{\pm}" is verbatim).
        binary(command)
        i = skipSpaces(src, i)
        continue
      }
      out += command
      const verbatim = VERBATIM_ARGS[name]
      if (verbatim) {
        for (let k = 0; k < verbatim; k++) {
          // Optional [..] argument (\sqrt[n], \dv[2]) is not used by these; copy groups as they are.
          const j = skipSpaces(src, i)
          if (src[j] !== '{') break
          const end = groupEnd(src, j)
          out += keep(src.slice(j, end))
          i = end
        }
      }
      continue
    }

    if (c === '^' || c === '_') {
      // Exponents and indices are copied as written: ^{-2}, _{n+1}, ^2.
      out = out.replace(/[ \t]+$/, '')
      out += c
      let j = skipSpaces(src, i + 1)
      if (src[j] === '{') {
        const end = groupEnd(src, j)
        out += keep(src.slice(j, end))
        i = end
      } else if (src[j] === '\\') {
        const m = /^\\([a-zA-Z]+|.)/.exec(src.slice(j))!
        out += m[0]
        i = j + m[0].length
      } else {
        out += src[j] ?? ''
        i = j + 1
      }
      continue
    }

    if (c === '{' && src[i + 1] === ',' && src[i + 2] === '}') {
      // 9{,}81: the French decimal comma.
      out += '{,}'
      i += 3
      continue
    }

    if (c === '=' || c === '<' || c === '>') {
      binary(c)
      i = skipSpaces(src, i + 1)
      continue
    }

    if (c === '+' || c === '-') {
      const before = out.replace(/[ \t]+$/, '')
      if (UNARY_CONTEXT.test(before)) {
        out = before + (before === '' || /[({[^_]$/.test(before) ? '' : ' ') + c
        i = skipSpaces(src, i + 1)
      } else {
        binary(c)
        i = skipSpaces(src, i + 1)
      }
      continue
    }

    if (c === ',') {
      trimEnd()
      out += ', '
      i = skipSpaces(src, i + 1)
      continue
    }

    if (c === ' ' || c === '\t') {
      if (!/[ \t]$/.test(out) && out !== '') out += ' '
      i = skipSpaces(src, i)
      continue
    }

    // \frac{1}{2}g → \frac{1}{2} g: a letter right after a closing brace gets a space.
    if (/[a-zA-Z]/.test(c) && /\}$|\u0000$/.test(out) && !out.endsWith('{,}')) out += ' '
    out += c
    i++
  }
  // No space just inside braces or parentheses, none at the ends.
  return out
    .replace(/([{([]) +/g, '$1')
    .replace(/ +([})\]])/g, '$1')
    .trim()
    .replace(/\u0000(\d+)\u0000/g, (_m, n: string) => kept[Number(n)])
}

const ALIGNED = /\\begin\{(aligned|align\*?|alignedat|split|cases|dcases|rcases|matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|smallmatrix|array|gathered|eqnarray\*?)\}\s*$/

/** Splits a row at its top-level `&` (not inside braces). */
function cells(row: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (let i = 0; i < row.length; i++) {
    const c = row[i]
    if (c === '\\') {
      current += c + (row[i + 1] ?? '')
      i++
      continue
    }
    if (c === '{') depth++
    if (c === '}') depth--
    if (c === '&' && depth === 0) {
      parts.push(current.trim())
      current = ''
    } else current += c
  }
  parts.push(current.trim())
  return parts
}

/** Splits text at top-level `\\` (row ends), keeping each row's `\\`. */
function rows(text: string): string[] {
  const out: string[] = []
  let depth = 0
  let current = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '\\' && text[i + 1] === '\\' && depth === 0) {
      out.push(current.trim() + ' \\\\')
      current = ''
      i++
      continue
    }
    if (c === '\\') {
      current += c + (text[i + 1] ?? '')
      i++
      continue
    }
    if (c === '{') depth++
    if (c === '}') depth--
    current += c
  }
  if (current.trim()) out.push(current.trim())
  return out
}

/** Lines `\begin…` and `\end…` stay as written; `\begin{x}` alone on a line opens a block. */
function opens(line: string): boolean {
  const begins = (line.match(/\\begin\{/g) ?? []).length
  const ends = (line.match(/\\end\{/g) ?? []).length
  return begins > ends
}

function closes(line: string): boolean {
  return line.startsWith('\\end{')
}

/**
 * Lays out the content of a display formula: one LaTeX line per source line, spaced,
 * indented by `indent` plus two spaces per open environment, with the rows of alignment
 * environments split one per line and their `&` aligned in columns.
 */
export function formatLatexBlock(lines: string[], indent: string): string[] {
  // 1. Space each line; split the rows of alignment environments onto their own lines.
  const flat: string[] = []
  const envStack: boolean[] = []
  for (const raw of lines) {
    const line = raw.trim()
    if (line === '') continue
    if (closes(line)) {
      envStack.pop()
      flat.push(spaceLatex(line))
      continue
    }
    if (ALIGNED.test(line) && opens(line)) {
      envStack.push(true)
      flat.push(spaceLatex(line))
      continue
    }
    if (opens(line)) {
      envStack.push(false)
      flat.push(spaceLatex(line))
      continue
    }
    if (envStack[envStack.length - 1]) {
      for (const row of rows(line)) flat.push(row)
    } else {
      flat.push(spaceLatex(line))
    }
  }

  // 2. Indent and align the & of each alignment environment.
  const out: string[] = []
  let depth = 0
  let i = 0
  while (i < flat.length) {
    const line = flat[i]
    if (closes(line)) depth = Math.max(0, depth - 1)
    const pad = indent + '  '.repeat(depth)
    if (ALIGNED.test(line) && opens(line)) {
      out.push(pad + line)
      depth++
      // Collect the rows of this environment (no nested environment inside).
      const body: string[] = []
      let j = i + 1
      while (j < flat.length && !closes(flat[j]) && !opens(flat[j])) body.push(flat[j++])
      if (j < flat.length && closes(flat[j])) {
        const rowPad = indent + '  '.repeat(depth)
        for (const row of alignRows(body)) out.push(rowPad + row)
        i = j
        continue
      }
      i++
      continue
    }
    out.push(pad + line)
    if (opens(line)) depth++
    i++
  }
  return out
}

/** Aligns the `&` columns of rows (each a LaTeX row, possibly ending with `\\`). */
function alignRows(body: string[]): string[] {
  const table = body.map((row) => {
    const ending = row.endsWith('\\\\')
    const content = ending ? row.slice(0, -2).trim() : row
    return { cells: cells(content).map(spaceLatex), ending }
  })
  const columns = Math.max(...table.map((r) => r.cells.length))
  const widths: number[] = []
  for (let c = 0; c < columns - 1; c++) {
    widths[c] = Math.max(...table.map((r) => (c < r.cells.length - 1 ? [...r.cells[c]].length : 0)))
  }
  return table.map(({ cells: row, ending }) => {
    let joined = ''
    row.forEach((cell, c) => {
      if (c > 0) {
        // "&=" keeps the relation against the ampersand, as in LaTeX: v(t) &= v_0.
        const relation = /^(=|<|>|\\(leq|geq|le|ge|neq|approx|simeq|sim|propto|equiv|to|Rightarrow|Leftrightarrow)(?![a-zA-Z]))/.test(cell)
        joined += relation ? ' &' : ' & '
      }
      joined += c < row.length - 1 ? cell + ' '.repeat(widths[c] - [...cell].length) : cell
    })
    joined = joined.replace(/ +$/, '')
    return ending ? `${joined} \\\\` : joined
  })
}
