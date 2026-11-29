import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { applyChanges, diffChanges, formatDocument } from '@render/format'
import { spaceLatex } from '@render/latexFormat'
import { renderDocument } from '@render/markdown'
import { WELCOME_DOCUMENT } from '../src/main/welcome'

describe('the agreed example', () => {
  it('spaces, indents and aligns a display formula, with a blank line after the heading', () => {
    const before = [
      '## Free fall',
      '$$',
      '\\begin{aligned}',
      'v(t)&=v_0-g t\\\\',
      'z(t)&= z_0+v_0 t-\\frac{1}{2}g t^2',
      '\\end{aligned}',
      '$$ {#eq:motion}'
    ].join('\n')
    expect(formatDocument(before)).toBe(
      [
        '## Free fall',
        '',
        '$$',
        '  \\begin{aligned}',
        '    v(t) &= v_0 - g t \\\\',
        '    z(t) &= z_0 + v_0 t - \\frac{1}{2} g t^2',
        '  \\end{aligned}',
        '$$ {#eq:motion}',
        ''
      ].join('\n')
    )
  })
})

describe('LaTeX spacing', () => {
  const cases: [string, string][] = [
    ['E=mc^2', 'E = mc^2'],
    ['a+b-c', 'a + b - c'],
    ['x=-1', 'x = -1'],
    ['-g t', '-g t'],
    ['f(x,y)', 'f(x, y)'],
    ['e^{-t/\\tau}', 'e^{-t/\\tau}'],
    ['a_{n+1}=a_n+r', 'a_{n+1} = a_n + r'],
    ['g=\\SI{9.81}{m.s^-2}', 'g = \\SI{9.81}{m.s^-2}'],
    ['9{,}81', '9{,}81'],
    ['x\\leq1', 'x \\leq 1'],
    ['\\text{if } x>0', '\\text{if } x > 0'],
    ['u_C=E\\left(1-e^{-t}\\right)', 'u_C = E\\left(1 - e^{-t}\\right)'],
    ['( a + b )', '(a + b)'],
    ['\\vec{u}\\cdot\\vec{v}', '\\vec{u} \\cdot \\vec{v}'],
    ['x   =   2', 'x = 2'],
    ['\\frac{\\d x}{\\d t}', '\\frac{\\d x}{\\d t}']
  ]
  for (const [before, after] of cases) {
    it(`${before} → ${after}`, () => expect(spaceLatex(before)).toBe(after))
  }
})

describe('Markdown structure', () => {
  it('puts one blank line around headings, formulas, figures and code, at most one in a row', () => {
    expect(formatDocument('# Title\nText\n\n\n\nMore\n![Setup](images/a.png)\nAfter')).toBe(
      '# Title\n\nText\n\nMore\n\n![Setup](images/a.png)\n\nAfter\n'
    )
    expect(formatDocument('Text\n```graph\nplot:x\n```\nAfter')).toBe('Text\n\n```graph\nplot: x\n```\n\nAfter\n')
  })

  it('renumbers ordered lists from their first number, level by level', () => {
    expect(formatDocument('1. a\n1. b\n   1. x\n   5. y\n7. c\n\nText\n\n3. new\n3. list')).toBe(
      '1. a\n2. b\n   1. x\n   2. y\n3. c\n\nText\n\n3. new\n4. list\n'
    )
  })

  it('keeps formulas inside list items tight to their item', () => {
    expect(formatDocument('1. Show that\n   $$\n   z=g t^2\n   $$ {#eq:z}\n2. Next')).toBe(
      '1. Show that\n   $$\n     z = g t^2\n   $$ {#eq:z}\n2. Next\n'
    )
  })

  it('formats inline maths but not code, text or the settings block', () => {
    expect(formatDocument('---\ntitle: a=b\n---\nSo $a=b+c$ and `$x=y$`.  ')).toBe(
      '---\ntitle: a=b\n---\nSo $a = b + c$ and `$x=y$`.\n'
    )
    expect(formatDocument('```python\nx=1  \n```')).toBe('```python\nx=1  \n```\n')
  })

  it('tidies graph lines but not their quoted labels', () => {
    expect(formatDocument('```graph\ng=9.81\nx:t from 0 to 2,label "t (s)"\npoints:(1,2) (3,4) , label "a,b"\n```')).toBe(
      '```graph\ng = 9.81\nx: t from 0 to 2, label "t (s)"\npoints: (1, 2) (3, 4), label "a,b"\n```\n'
    )
  })

  it('formats single-line formulas and leaves an unfinished $$ alone', () => {
    expect(formatDocument('$$E=mc^2$$ {#eq:e}')).toBe('$$ E = mc^2 $$ {#eq:e}\n')
    expect(formatDocument('$$\nx=1')).toBe('$$\nx=1\n')
  })

  it('aligns cases and splits rows written on one line', () => {
    expect(formatDocument('$$\nf(x)=\\begin{cases}\n1&\\text{if } x>0\\\\ -1 & \\text{otherwise}\n\\end{cases}\n$$')).toBe(
      '$$\n  f(x) = \\begin{cases}\n    1  & \\text{if } x > 0 \\\\\n    -1 & \\text{otherwise}\n  \\end{cases}\n$$\n'
    )
  })

  it('keeps Windows line endings', () => {
    expect(formatDocument('# A\r\nText')).toBe('# A\r\n\r\nText\r\n')
  })
})

function examples(): { name: string; text: string }[] {
  const root = join(__dirname, '..', 'resources', 'getting-started')
  const walk = (folder: string): string[] =>
    readdirSync(folder).flatMap((name) => {
      const path = join(folder, name)
      return statSync(path).isDirectory() ? walk(path) : name.endsWith('.md') ? [path] : []
    })
  return [
    { name: 'welcome', text: WELCOME_DOCUMENT },
    ...walk(root).map((path) => ({ name: path.slice(root.length + 1), text: readFileSync(path, 'utf8') }))
  ]
}

/** The rendered HTML without line markers (formatting moves lines, not content). */
const rendered = (source: string) =>
  renderDocument(source, [], { today: new Date(2026, 10, 29) })
    .html.replace(/ data-line="\d+"/g, '')
    // KaTeX keeps a copy of the LaTeX source for screen readers; spacing changes it, not the drawing.
    .replace(/<annotation encoding="application\/x-tex">[\s\S]*?<\/annotation>/g, '')

describe('formatting real exercises', () => {
  for (const { name, text } of examples()) {
    it(`${name}: same rendering after formatting, and formatting is stable`, () => {
      const once = formatDocument(text)
      expect(rendered(once)).toBe(rendered(text))
      expect(formatDocument(once)).toBe(once)
    })
  }
})

describe('diffChanges', () => {
  it('turns one text into the other with small, ordered edits', () => {
    const pairs: [string, string][] = [
      ['a\nb\nc', 'a\nB\nc'],
      ['a\nc', 'a\nb\nc'],
      ['a\nb\nc', 'a\nc'],
      ['x', 'x\n'],
      ['x\n\n\n\ny', 'x\n\ny'],
      ['', 'abc'],
      ['line one=1', 'line one = 1']
    ]
    for (const [before, after] of pairs) expect(applyChanges(before, diffChanges(before, after))).toBe(after)
    for (const { text } of examples()) expect(applyChanges(text, diffChanges(text, formatDocument(text)))).toBe(formatDocument(text))
  })

  it('replaces only the part of a line that changed', () => {
    expect(diffChanges('keep\nE=mc^2 here\nkeep', 'keep\nE = mc^2 here\nkeep')).toEqual([{ from: 6, to: 7, insert: ' = ' }])
  })
})
