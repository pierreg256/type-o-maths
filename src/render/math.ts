import katex from 'katex'

export interface MathResult {
  html: string
  error: string | null
}

const MAX_CACHE = 2000
const cache = new Map<string, MathResult>()

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

/**
 * Renders one formula with KaTeX. Results are cached so unchanged formulas are not
 * re-rendered on every keystroke. Errors never throw: they render as a red inline box.
 */
export function renderMath(source: string, displayMode: boolean): MathResult {
  const key = (displayMode ? 'D' : 'I') + source
  const cached = cache.get(key)
  if (cached) return cached

  let result: MathResult
  try {
    const html = katex.renderToString(source, {
      displayMode,
      throwOnError: true,
      strict: 'ignore',
      trust: false,
      output: 'htmlAndMathml'
    })
    result = { html, error: null }
  } catch (err) {
    const message = err instanceof katex.ParseError ? err.rawMessage : String(err)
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
