import { describe, expect, it } from 'vitest'
import { CATALOG, CATEGORIES, previewOf, toSnippet } from '../src/renderer/src/editor/catalog'
import { renderMath } from '@render/math'

describe('LaTeX catalog', () => {
  it('renders every preview and every inserted formula without error', () => {
    for (const entry of CATALOG) {
      expect(renderMath(previewOf(entry), false).error, `${entry.label} preview`).toBeNull()
      const filled = entry.insert.replace(/#\d/g, 'x')
      expect(renderMath(filled, true).error, `${entry.label} insert`).toBeNull()
    }
  })

  it('puts every entry in a known category', () => {
    for (const entry of CATALOG) expect(CATEGORIES).toContain(entry.category)
  })

  it('converts fields to snippet placeholders and protects escaped braces', () => {
    expect(toSnippet('\\frac{#1}{#2}')).toBe('\\frac{${1}}{${2}}${}')
    expect(toSnippet('\\left\\{ #1 \\right\\}')).toBe('\\left\\\\{ ${1} \\right\\\\}${}')
  })
})

import { isInMath } from '../src/renderer/src/editor/mathRegions'

describe('isInMath', () => {
  const at = (marked: string) => isInMath(marked.replace('|', ''), marked.indexOf('|'))
  it('detects inline and display maths, closed or still open', () => {
    expect(at('a $x|$ b')).toBe(true)
    expect(at('a $x$ |b')).toBe(false)
    expect(at('a $\\fr|')).toBe(true)
    expect(at('$$\nx = |\n$$')).toBe(true)
    expect(at('$$\nx\n$$\n|')).toBe(false)
    expect(at('price \\$5 |')).toBe(false)
    expect(at('$a$\n|')).toBe(false)
  })
})
