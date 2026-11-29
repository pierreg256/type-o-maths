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

describe('numbered equations', () => {
  const doc = [
    'See @eq:newton and @eq:energy.',
    '',
    '$$',
    '\\sum \\vec{F} = m \\vec{a}',
    '$$ {#eq:newton}',
    '',
    '$$ x = 1 $$',
    '',
    '$$ E = \\frac{1}{2} m v^2 $$ {#eq:energy}'
  ].join('\n')

  it('numbers labelled equations in order and links references', () => {
    const { html, refErrors, mathErrors } = renderDocument(doc)
    expect(mathErrors).toBe(0)
    expect(refErrors).toBe(0)
    expect(html).toContain('<a class="eq-ref" href="#eq:newton">(1)</a>')
    expect(html).toContain('<a class="eq-ref" href="#eq:energy">(2)</a>')
    expect(html).toContain('id="eq:newton"')
    expect(html.match(/class="katex-tag"/g)).toHaveLength(2)
  })

  it('flags unknown references and duplicate labels', () => {
    const { html, refErrors } = renderDocument('@eq:missing\n\n$$ a $$ {#eq:a}\n\n$$ b $$ {#eq:a}')
    expect(html).toContain('(??)')
    expect(html).toContain('is used by two equations')
    expect(refErrors).toBe(2)
  })

  it('ignores e-mail-like text', () => {
    expect(renderDocument('mail me@eq:x').html).not.toContain('(??)')
  })

  it('uses the decimal separator from the settings', () => {
    expect(renderDocument('$\\num{9.81}$').html).toContain('9,81')
    expect(renderDocument('---\ndecimal: "."\n---\n$\\num{9,81}$').html).toContain('9.81')
  })
})

describe('welcome document', () => {
  it('renders without errors', async () => {
    const { WELCOME_DOCUMENT } = await import('../src/main/welcome')
    const { html, mathErrors, refErrors } = renderDocument(WELCOME_DOCUMENT)
    expect(mathErrors).toBe(0)
    expect(refErrors).toBe(0)
    expect(html).toContain('<a class="eq-ref" href="#eq:newton">(1)</a>')
  })
})

describe('page breaks', () => {
  it('turns \\newpage on its own line into a page break', () => {
    const { html } = renderDocument('Page 1\n\n\\newpage\n\nPage 2\n\n\\pagebreak')
    expect(html.match(/class="page-break"/g)).toHaveLength(2)
    expect(html).toContain('<div class="page-break" data-line="2" aria-hidden="true"></div>')
    expect(renderDocument('Text \\newpage inside').html).not.toContain('page-break')
  })
})
