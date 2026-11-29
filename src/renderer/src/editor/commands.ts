import { EditorSelection } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { snippet } from '@codemirror/autocomplete'
import { toSnippet, type LatexEntry } from './catalog'
import { isInMath } from './mathRegions'

/**
 * Escapes text so a snippet template inserts it as is. Only `${`, `#{`, `\{` and `\}` are
 * special in a template.
 */
function literal(text: string): string {
  return text.replace(/\\([{}])/g, '\\\\$1').replace(/([$#])\{/g, '$1\\{')
}

function insertSnippet(view: EditorView, template: string): void {
  const { from, to } = view.state.selection.main
  snippet(template)(view, null, from, to)
  view.focus()
}

/** `$…$` around the selection, or an empty pair with the cursor inside. */
export function insertInlineMath(view: EditorView): void {
  view.dispatch(
    view.state.changeByRange((range) => {
      const text = view.state.sliceDoc(range.from, range.to)
      return {
        changes: { from: range.from, to: range.to, insert: '$' + text + '$' },
        range: text ? EditorSelection.range(range.from + 1, range.to + 1) : EditorSelection.cursor(range.from + 1)
      }
    })
  )
  view.focus()
}

/** Text needed before an insertion so that it starts on its own line, after a blank line. */
function blockPrefix(view: EditorView, pos: number): string {
  const line = view.state.doc.lineAt(pos)
  if (line.text.slice(0, pos - line.from).trim() !== '') return '\n\n'
  const previous = line.number > 1 ? view.state.doc.line(line.number - 1).text : ''
  return previous.trim() === '' ? '' : '\n'
}

/** A `$$` block around the selection, or an empty one with the cursor inside. */
export function insertDisplayMath(view: EditorView): void {
  const { from, to } = view.state.selection.main
  const text = view.state.sliceDoc(from, to)
  const prefix = blockPrefix(view, from)
  view.dispatch({
    changes: { from, to, insert: prefix + '$$\n' + text + '\n$$\n' },
    selection: EditorSelection.cursor(from + prefix.length + 3 + text.length)
  })
  view.focus()
}

/** A numbered equation: Tab goes from the formula to its label. */
export function insertNumberedEquation(view: EditorView): void {
  const { from, to } = view.state.selection.main
  const selected = view.state.sliceDoc(from, to)
  const formula = selected ? literal(selected) : '${formula}'
  insertSnippet(view, blockPrefix(view, from) + '$$\n' + formula + '\n$$ {#eq:${label}}\n${}')
}

/** A ```graph block to fill in: Tab goes from the end of the range to the y label, then the function. */
export function insertGraph(view: EditorView): void {
  const { from } = view.state.selection.main
  insertSnippet(
    view,
    blockPrefix(view, from) +
      '```graph\nx: t from 0 to ${1:5}, label "t (s)"\ny: label "${2:x (m)}"\nplot: ${3:2t + 1}, label "$x(t)$"\n```\n${4}'
  )
}

/**
 * Inserts a catalog entry at the cursor. The selection replaces the first field, and
 * outside maths the command is wrapped in `$…$`.
 */
export function insertEntry(view: EditorView, entry: LatexEntry): void {
  const { from, to } = view.state.selection.main
  const selected = view.state.sliceDoc(from, to)
  let template = toSnippet(entry.insert)
  if (selected && template.includes('${1}')) template = template.replace('${1}', () => literal(selected))
  if (!isInMath(view.state.doc.toString(), from)) template = '$' + template + '$'
  insertSnippet(view, template)
}
