import { describe, expect, it } from 'vitest'
import { renderDocument } from '@render/markdown'

describe('renderDocument', () => {
  it('renders inline math with KaTeX', () => {
    const { html, mathErrors } = renderDocument('Energy $E = mc^2$ here.')
    expect(html).toContain('class="katex"')
    expect(html).not.toContain('$E')
    expect(mathErrors).toBe(0)
  })

  it('renders single-line and multi-line display math', () => {
    const one = renderDocument('$$ x^2 $$')
    expect(one.html).toContain('katex-display')
    const multi = renderDocument('$$\nz(t) = \\frac{1}{2} g t^2\n$$')
    expect(multi.html).toContain('katex-display')
    expect(multi.html).toContain('data-line="0"')
  })

  it('does not treat prices as math', () => {
    const { html } = renderDocument('It costs 5 $ and 10 $.')
    expect(html).not.toContain('katex')
    expect(renderDocument('From $5 to $10').html).not.toContain('katex')
  })

  it('keeps escaped dollars literal', () => {
    const { html } = renderDocument('A \\$ sign and $x$')
    expect(html).toContain('A $ sign')
    expect(html).toContain('katex')
  })

  it('shows LaTeX errors inline without breaking the rest', () => {
    const { html, mathErrors } = renderDocument('Bad $\\frac{1}{$ then **bold**')
    expect(mathErrors).toBe(1)
    expect(html).toContain('math-error')
    expect(html).toContain('<strong>bold</strong>')
  })

  it('leaves an unclosed $$ as text while typing', () => {
    const { html } = renderDocument('$$\nx = 1\n\nNext paragraph')
    expect(html).toContain('Next paragraph')
    expect(html).not.toContain('katex-display')
  })

  it('hides front matter and keeps source line numbers aligned', () => {
    const { html } = renderDocument('---\ntitle: Free fall\n---\n# Heading')
    expect(html).not.toContain('title: Free fall')
    expect(html).toContain('<h1 data-line="3">Heading</h1>')
  })

  it('tags blocks with their source line', () => {
    const { html } = renderDocument('First\n\n- a\n- b\n\nLast')
    expect(html).toContain('<p data-line="0">')
    expect(html).toContain('<ul data-line="2">')
    expect(html).toContain('<p data-line="5">')
  })
})
