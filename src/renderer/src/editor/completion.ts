import { Prec, type Extension } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import {
  acceptCompletion,
  autocompletion,
  snippetCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult
} from '@codemirror/autocomplete'
import { renderMath } from '@render/math'
import { CATALOG, previewOf, toSnippet, type LatexEntry } from './catalog'
import { isInMath } from './mathRegions'

function info(entry: LatexEntry): () => HTMLElement {
  return () => {
    const el = document.createElement('div')
    el.className = 'cm-latex-info'
    const formula = document.createElement('div')
    formula.className = 'cm-latex-info-formula'
    formula.innerHTML = renderMath(previewOf(entry), true).html
    const code = document.createElement('code')
    code.textContent = entry.insert.replace(/#\d/g, '…')
    el.append(formula, code)
    return el
  }
}

function options(wrapInDollars: boolean): Completion[] {
  return CATALOG.filter((entry) => entry.label.startsWith('\\')).map((entry) => {
    const template = toSnippet(entry.insert)
    return snippetCompletion(wrapInDollars ? '$' + template + '$' : template, {
      label: entry.label,
      detail: entry.detail,
      info: info(entry),
      type: 'keyword'
    })
  })
}

const inMathOptions = options(false)
// Outside maths, the command is inserted between $…$ so that it renders.
const inTextOptions = options(true)

/** `\fr…` → `\frac{}{}`, with Tab moving between the braces. */
function latexCommands(context: CompletionContext): CompletionResult | null {
  const word = context.matchBefore(/\\[a-zA-Z]*/)
  if (!word || (word.text.length < 2 && !context.explicit)) return null
  const inMath = isInMath(context.state.doc.toString(), word.from)
  return { from: word.from, options: inMath ? inMathOptions : inTextOptions, validFor: /^\\[a-zA-Z]*$/ }
}

/** `@eq:` → the equation labels defined in the document. */
function equationLabels(context: CompletionContext): CompletionResult | null {
  const word = context.matchBefore(/@eq:[\w:.-]*/)
  if (!word) return null
  const labels = new Set<string>()
  for (const match of context.state.doc.toString().matchAll(/\{#(eq:[\w:.-]+)\}/g)) labels.add(match[1])
  return {
    from: word.from,
    options: [...labels].map((label) => ({ label: '@' + label, detail: 'equation number', type: 'variable' })),
    validFor: /^@eq:[\w:.-]*$/
  }
}

export const latexAutocomplete: Extension = [
  autocompletion({ override: [latexCommands, equationLabels], icons: false, maxRenderedOptions: 60 }),
  // Tab accepts a suggestion; otherwise it moves between fields or indents as usual.
  Prec.highest(keymap.of([{ key: 'Tab', run: acceptCompletion }]))
]
