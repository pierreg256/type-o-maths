import katex from 'katex'
import { expandPhysics, NotationError, PHYSICS_MACROS, type Decimal } from './physics'

export interface MathResult {
  html: string
  error: string | null
}

export interface MathOptions {
  /** Decimal separator for \num and \SI. */
  decimal?: Decimal
  /** Equation number shown on the right of a display formula. */
  tag?: string
}

const MAX_CACHE = 2000
const cache = new Map<string, MathResult>()

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

/**
 * Renders one formula with KaTeX, physics notation included. Results are cached so
 * unchanged formulas are not re-rendered on every keystroke. Errors never throw: they
 * render as a red box showing the formula and the message.
 */
export function renderMath(source: string, displayMode: boolean, options: MathOptions = {}): MathResult {
  const decimal = options.decimal ?? ','
  const key = `${displayMode ? 'D' : 'I'}${decimal}${options.tag ?? ''}\u0000${source}`
  const cached = cache.get(key)
  if (cached) return cached

  let result: MathResult
  try {
    let tex = expandPhysics(source, decimal)
    if (options.tag) tex += `\\tag{${options.tag}}`
    const html = katex.renderToString(tex, {
      displayMode,
      throwOnError: true,
      strict: 'ignore',
      trust: false,
      output: 'htmlAndMathml',
      // KaTeX adds \gdef definitions to this object: give it a fresh copy every time.
      macros: { ...PHYSICS_MACROS }
    })
    result = { html, error: null }
  } catch (err) {
    const detail =
      err instanceof katex.ParseError ? err.rawMessage : err instanceof NotationError ? err.message : String(err)
    const message = detail.includes('Unexpected end of input in a macro argument')
      ? 'A LaTeX argument is incomplete. Add its closing brace (}).'
      : detail
    const tag = displayMode ? 'div' : 'span'
    result = {
      html:
        `<${tag} class="math-error${displayMode ? ' math-error-display' : ''}">` +
        `<code class="math-error-source">${escapeHtml(source)}</code>` +
        `<span class="math-error-message">${escapeHtml(message)}</span></${tag}>`,
      error: message
    }
  }

  if (cache.size >= MAX_CACHE) cache.clear()
  cache.set(key, result)
  return result
}
