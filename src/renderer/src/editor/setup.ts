import { EditorState, RangeSetBuilder, type Extension } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  ViewPlugin,
  keymap,
  highlightActiveLine,
  drawSelection,
  dropCursor,
  highlightSpecialChars,
  type DecorationSet,
  type ViewUpdate
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import type { MarkdownConfig } from '@lezer/markdown'
import { languages } from '@codemirror/language-data'
import { HighlightStyle, syntaxHighlighting, bracketMatching, indentOnInput } from '@codemirror/language'
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search'
import { tags } from '@lezer/highlight'
import { MATH_REGION } from './mathRegions'
import { latexAutocomplete } from './completion'

/**
 * Highlights `$...$` and `$$...$$` regions, and LaTeX commands inside them.
 * Markdown's own parser does not know about maths, so this runs as a decoration pass.
 */
const LATEX_COMMAND = /\\(?:[a-zA-Z]+|.)/g

const mathMark = Decoration.mark({ class: 'cm-math' })
const delimiterMark = Decoration.mark({ class: 'cm-math-delim' })
const commandMark = Decoration.mark({ class: 'cm-math-cmd' })

function buildMathDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  const text = view.state.doc.toString()
  for (const match of text.matchAll(MATH_REGION)) {
    const start = match.index
    const end = start + match[0].length
    const delim = match[0].startsWith('$$') ? 2 : 1
    // Decorations must be added in order, and marks may nest: outer region first.
    const inner: [number, number, Decoration][] = [[start, start + delim, delimiterMark]]
    const body = match[0].slice(delim, -delim)
    for (const cmd of body.matchAll(LATEX_COMMAND)) {
      const from = start + delim + cmd.index
      inner.push([from, from + cmd[0].length, commandMark])
    }
    inner.push([end - delim, end, delimiterMark])
    builder.add(start, end, mathMark)
    for (const [from, to, deco] of inner) builder.add(from, to, deco)
  }
  return builder.finish()
}

const mathHighlighter = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = buildMathDecorations(view)
    }
    update(update: ViewUpdate) {
      if (update.docChanged) this.decorations = buildMathDecorations(update.view)
    }
  },
  { decorations: (plugin) => plugin.decorations }
)

/**
 * YAML front matter at the very top of the file. Without this, CodeMirror reads
 * `title: …` followed by `---` as a setext heading.
 */
const frontMatter: MarkdownConfig = {
  defineNodes: [{ name: 'FrontMatter', style: tags.meta }],
  parseBlock: [
    {
      name: 'FrontMatter',
      before: 'HorizontalRule',
      parse(cx, line) {
        if (cx.lineStart !== 0 || line.text.trimEnd() !== '---') return false
        const start = cx.lineStart
        let closed = false
        while (cx.nextLine()) {
          if (line.text.trimEnd() === '---') {
            closed = true
            break
          }
        }
        if (!closed) return false
        const end = cx.lineStart + line.text.length
        cx.nextLine()
        cx.addElement(cx.elt('FrontMatter', start, end))
        return true
      }
    }
  ]
}

const markdownHighlight = HighlightStyle.define([
  { tag: tags.heading1, class: 'cm-h cm-h1' },
  { tag: tags.heading2, class: 'cm-h cm-h2' },
  { tag: [tags.heading3, tags.heading4, tags.heading5, tags.heading6], class: 'cm-h cm-h3' },
  { tag: tags.strong, class: 'cm-strong' },
  { tag: tags.emphasis, class: 'cm-em' },
  { tag: tags.strikethrough, class: 'cm-strike' },
  { tag: [tags.link, tags.url], class: 'cm-link' },
  { tag: tags.monospace, class: 'cm-mono' },
  { tag: tags.quote, class: 'cm-quote' },
  { tag: [tags.processingInstruction, tags.contentSeparator], class: 'cm-mark' },
  { tag: tags.meta, class: 'cm-frontmatter' },
  { tag: [tags.keyword, tags.operator], class: 'cm-code-keyword' },
  { tag: [tags.string, tags.special(tags.string)], class: 'cm-code-string' },
  { tag: tags.comment, class: 'cm-code-comment' },
  { tag: [tags.number, tags.bool, tags.atom], class: 'cm-code-number' }
])

export interface EditorCallbacks {
  onChange(text: string): void
}

export function editorExtensions(callbacks: EditorCallbacks): Extension[] {
  return [
    highlightSpecialChars(),
    history(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    EditorView.lineWrapping,
    markdown({ base: markdownLanguage, codeLanguages: languages, extensions: [frontMatter] }),
    syntaxHighlighting(markdownHighlight),
    mathHighlighter,
    latexAutocomplete,
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, indentWithTab]),
    EditorView.contentAttributes.of({ spellcheck: 'true', autocorrect: 'off', autocapitalize: 'off' }),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) callbacks.onChange(update.state.doc.toString())
    })
  ]
}
