import { describe, expect, it } from 'vitest'
import { parseGraph, renderGraph } from '@render/graph'
import { renderDocument } from '@render/markdown'

const FREE_FALL = `title: Free fall
g = 9.81
x: t from 0 to 3, label "t (s)"
y: label "$z$ (m)"
plot: g t^2 / 2, label "$z(t)$"
plot: 5t, label "5t", dashed, color red
points: (0, 0) (1, 4.8) (2, 19.9), label "measures"`

describe('parseGraph', () => {
  it('reads settings, constants, plots and points', () => {
    const spec = parseGraph(FREE_FALL)
    expect(spec.title).toBe('Free fall')
    expect(spec.constants).toEqual({ g: 9.81 })
    expect(spec.x).toEqual({ variable: 't', label: 't (s)', from: 0, to: 3 })
    expect(spec.series.map((s) => [s.kind, s.label, s.dash, s.color])).toEqual([
      ['plot', '$z(t)$', 'solid', '#1f4e9c'],
      ['plot', '5t', 'dashed', '#c0392b'],
      ['points', 'measures', 'solid', '#2e7d32']
    ])
    expect(spec.series[0].fn!({ g: 9.81, t: 2 })).toBeCloseTo(19.62)
    expect(spec.series[2].points).toEqual([
      [0, 0],
      [1, 4.8],
      [2, 19.9]
    ])
  })

  it('accepts x: after plot: and bounds using constants', () => {
    const spec = parseGraph('T = 2\nplot: sin(2 pi t / T)\nx: t from 0 to 2T')
    expect(spec.x.to).toBe(4)
  })

  it('explains mistakes with their line', () => {
    const cases: [string, string][] = [
      ['plot: k x', 'line 1: Unknown name "k"'],
      ['plot: t^2', 'the variable is x unless'],
      ['x: from 3 to 1\nplot: x', 'line 1: The end of the range must be larger'],
      ['plot: x, label oops', 'line 1: Write the text between quotes'],
      ['plot: x, wavy', 'line 1: Unknown option "wavy"'],
      ['plot: x, color pink', 'Unknown colour "pink"'],
      ['colour: red', 'line 1: Unknown setting "colour"'],
      ['points: 1 2', 'line 1: Write points as (x, y) pairs'],
      ['title: nothing', 'Add at least one "plot:"'],
      ['hello', 'line 1: Cannot read this line']
    ]
    for (const [source, message] of cases) {
      let error: { message: string; line: number } | null = null
      try {
        parseGraph(source)
      } catch (err) {
        error = err as { message: string; line: number }
      }
      expect(error, source).not.toBeNull()
      expect(`line ${error!.line}: ${error!.message}`, source).toContain(message)
    }
  })
})

describe('renderGraph', () => {
  it('draws an SVG with ticks, labels, legend and title', () => {
    const { html, error } = renderGraph(FREE_FALL, ',')
    expect(error).toBeNull()
    expect(html).toContain('<svg viewBox="0 0 1000 620"')
    expect(html.match(/<path d="M/g)).toHaveLength(2)
    expect(html.match(/r="5.5"/g)).toHaveLength(3)
    expect(html).toContain('class="g-label g-xtick"')
    expect(html).toContain('0,5') // decimal comma on ticks
    expect(html).toContain('t (s)')
    expect(html).toContain('class="katex"') // $z$ in the y label
    expect(html).toContain('<figcaption class="g-title">Free fall</figcaption>')
    expect(html).toContain('class="g-legend"')
  })

  it('breaks curves at asymptotes instead of drawing vertical lines', () => {
    const { html } = renderGraph('x: from -3 to 3\nplot: 1/x', '.')
    const path = /<path d="([^"]+)"/.exec(html)![1]
    expect(path.match(/M/g)!.length).toBeGreaterThanOrEqual(2)
  })

  it('sets the width and shows errors in a red box', () => {
    expect(renderGraph('width: 60%\nplot: x', '.').html).toContain('style="width:60%"')
    const bad = renderGraph('plot: x +', '.')
    expect(bad.error).toContain('ends too early')
    expect(bad.html).toContain('graph, line 1')
  })

  it('is used for ```graph fences, other fences stay code', () => {
    const { html, mathErrors } = renderDocument('Text\n\n```graph\nplot: x^2\n```\n\n```python\nprint(1)\n```')
    expect(html).toContain('<div class="graph-block" data-line="2"><figure class="graph"')
    expect(html).toContain("language-python")
    expect(mathErrors).toBe(0)
    expect(renderDocument('```graph\nplot: (\n```').mathErrors).toBe(1)
  })
})

describe('legend placement', () => {
  it('avoids the corner where the curve is', () => {
    // A rising curve fills the top right: the legend goes top left.
    expect(renderGraph('x: from 0 to 1\nplot: x^2, label "rising"', '.').html).toMatch(/class="g-legend" style="left:[^;]+;top:/)
    // A falling curve fills the top left: the legend stays top right.
    expect(renderGraph('x: from 0 to 1\nplot: 1 - x^2, label "falling"', '.').html).toMatch(/class="g-legend" style="right:[^;]+;top:/)
  })
})
