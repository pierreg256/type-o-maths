/**
 * ```graph blocks: function plots and measured points, drawn as SVG (sharp in the PDF).
 *
 *     title: Free fall
 *     g = 9.81
 *     x: t from 0 to 3, label "t (s)"
 *     y: label "z (m)"
 *     plot: g t^2 / 2, label "$z(t)$"
 *     points: (0, 0) (1, 4.8) (2, 19.9), label "measures"
 *
 * Text (title, labels, legend) is HTML laid over the drawing, so it uses the document's
 * font and may contain $maths$.
 */
import { compile, evaluateConstant, ExpressionError, type Compiled } from './expr'
import { renderMath } from './math'
import { escapeHtml } from './page'
import type { Decimal } from './physics'

export class GraphError extends Error {
  constructor(
    message: string,
    readonly line: number
  ) {
    super(message)
  }
}

type Dash = 'solid' | 'dashed' | 'dotted'

interface Series {
  kind: 'plot' | 'points'
  label: string
  color: string
  dash: Dash
  fn?: Compiled
  points?: [number, number][]
}

interface Axis {
  variable: string
  label: string
  from?: number
  to?: number
}

export interface GraphSpec {
  title: string
  x: Axis
  y: Axis
  grid: boolean
  legend: boolean
  width: string
  constants: Record<string, number>
  series: Series[]
}

const COLORS = ['#1f4e9c', '#c0392b', '#2e7d32', '#6a1b9a', '#d35400', '#00838f']
const NAMED_COLORS: Record<string, string> = {
  blue: '#1f4e9c',
  red: '#c0392b',
  green: '#2e7d32',
  purple: '#6a1b9a',
  orange: '#d35400',
  teal: '#00838f',
  black: '#111111',
  gray: '#777777',
  grey: '#777777'
}

/** Splits on commas outside parentheses and quotes. */
function splitTop(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let quoted = false
  let current = ''
  for (const c of text) {
    if (c === '"') quoted = !quoted
    if (!quoted && c === '(') depth++
    if (!quoted && c === ')') depth--
    if (c === ',' && depth === 0 && !quoted) {
      parts.push(current.trim())
      current = ''
    } else current += c
  }
  parts.push(current.trim())
  return parts.filter((part) => part !== '')
}

function quoted(text: string, line: number): string {
  const match = /^"(.*)"$/.exec(text.trim())
  if (!match) throw new GraphError(`Write the text between quotes: label "…".`, line)
  return match[1]
}

/** Reads `t from 0 to 3, label "t (s)"` (x) or `from -1 to 1, label "…"` (y). */
function readAxis(value: string, axis: Axis, constants: Record<string, number>, line: number, isX: boolean): void {
  for (const part of splitTop(value)) {
    const label = /^label\s+(.*)$/.exec(part)
    if (label) {
      axis.label = quoted(label[1], line)
      continue
    }
    const range = /^(?:([A-Za-z_À-ÖØ-öø-ɏͰ-Ͽ][\wÀ-ÖØ-öø-ɏͰ-Ͽ]*)\s+)?from\s+(.+?)\s+to\s+(.+)$/.exec(part)
    if (range) {
      if (range[1]) {
        if (!isX) throw new GraphError('Only the x axis has a variable name.', line)
        axis.variable = range[1]
      }
      axis.from = evaluateConstant(range[2], constants)
      axis.to = evaluateConstant(range[3], constants)
      if (!(axis.to > axis.from)) throw new GraphError('The end of the range must be larger than its start.', line)
      continue
    }
    if (isX && /^[A-Za-z_Ͱ-Ͽ]\w*$/.test(part)) {
      axis.variable = part
      continue
    }
    throw new GraphError(`Cannot read "${part}". Example: ${isX ? 'x: t from 0 to 3, label "t (s)"' : 'y: from 0 to 10, label "z (m)"'}`, line)
  }
}

function readStyle(options: string[], series: Series, line: number): void {
  for (const option of options) {
    const label = /^label\s+(.*)$/.exec(option)
    if (label) series.label = quoted(label[1], line)
    else if (option === 'dashed' || option === 'dotted' || option === 'solid') series.dash = option
    else if (/^colou?r\s+/.test(option)) {
      const color = option.replace(/^colou?r\s+/, '').trim().toLowerCase()
      if (NAMED_COLORS[color]) series.color = NAMED_COLORS[color]
      else if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(color)) series.color = color
      else throw new GraphError(`Unknown colour "${color}": use ${Object.keys(NAMED_COLORS).slice(0, 7).join(', ')} or #rrggbb.`, line)
    } else throw new GraphError(`Unknown option "${option}": use label "…", dashed, dotted or color red.`, line)
  }
}

/** Parses the text of a ```graph block. Throws GraphError with a 1-based line number. */
export function parseGraph(source: string): GraphSpec {
  const spec: GraphSpec = {
    title: '',
    x: { variable: 'x', label: '' },
    y: { variable: 'y', label: '' },
    grid: true,
    legend: true,
    width: '100%',
    constants: {},
    series: []
  }
  const pendingPlots: { expr: string; series: Series; line: number }[] = []
  let xLine = 0

  source.split('\n').forEach((raw, i) => {
    const line = i + 1
    const text = raw.trim()
    if (text === '' || text.startsWith('#') || text.startsWith('%')) return

    const constant = /^([A-Za-z_Ͱ-Ͽ][\wͰ-Ͽ]*)\s*=\s*(.+)$/.exec(text)
    if (constant && !text.includes(':')) {
      try {
        spec.constants[constant[1]] = evaluateConstant(constant[2], spec.constants)
      } catch (err) {
        throw new GraphError((err as Error).message, line)
      }
      return
    }

    const entry = /^([a-z]+)\s*:\s*(.*)$/.exec(text)
    if (!entry) throw new GraphError(`Cannot read this line. Lines look like "plot: …", "x: …" or "g = 9.81".`, line)
    const [, key, value] = entry
    try {
      switch (key) {
        case 'title':
          spec.title = value.replace(/^"(.*)"$/, '$1')
          break
        case 'x':
          xLine = line
          readAxis(value, spec.x, spec.constants, line, true)
          break
        case 'y':
          readAxis(value, spec.y, spec.constants, line, false)
          break
        case 'grid':
          spec.grid = !/^(false|no|off)$/i.test(value.trim())
          break
        case 'legend':
          spec.legend = !/^(false|no|off)$/i.test(value.trim())
          break
        case 'width': {
          const width = /^(\d+(?:\.\d+)?)\s*(%|cm|mm|px|em|in)?$/.exec(value.trim())
          if (!width) throw new GraphError('Width looks like 70% or 12cm.', line)
          spec.width = `${width[1]}${width[2] ?? '%'}`
          break
        }
        case 'plot': {
          const [expr, ...options] = splitTop(value)
          if (!expr) throw new GraphError('Write the function after "plot:", for example plot: 2t + 1.', line)
          const series: Series = { kind: 'plot', label: '', color: '', dash: 'solid' }
          readStyle(options, series, line)
          pendingPlots.push({ expr, series, line })
          spec.series.push(series)
          break
        }
        case 'points': {
          const pairs = [...value.matchAll(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)]
          const rest = value.replace(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, '').replace(/^[\s,]+/, '')
          if (pairs.length === 0) throw new GraphError('Write points as (x, y) pairs: points: (0, 0) (1, 2).', line)
          const points: [number, number][] = pairs.map((pair) => {
            const coords = splitTop(pair[1])
            if (coords.length !== 2) throw new GraphError(`"(${pair[1]})" should have two numbers: (x, y).`, line)
            return [evaluateConstant(coords[0], spec.constants), evaluateConstant(coords[1], spec.constants)]
          })
          const series: Series = { kind: 'points', label: '', color: '', dash: 'solid', points }
          readStyle(splitTop(rest), series, line)
          spec.series.push(series)
          break
        }
        default:
          throw new GraphError(`Unknown setting "${key}". Use title, x, y, plot, points, grid, legend or width.`, line)
      }
    } catch (err) {
      if (err instanceof GraphError) throw err
      throw new GraphError((err as Error).message, line)
    }
  })

  // Functions are compiled once the x variable is known (x: may come after plot:).
  const known = new Set([...Object.keys(spec.constants), spec.x.variable])
  for (const { expr, series, line } of pendingPlots) {
    try {
      series.fn = compile(expr, known)
    } catch (err) {
      const message = (err as Error).message
      const hint =
        err instanceof ExpressionError && message.startsWith('Unknown name') && !xLine
          ? ` (the variable is x unless the x line names another one: x: t from 0 to 3)`
          : ''
      throw new GraphError(message + hint, line)
    }
  }
  if (spec.series.length === 0) throw new GraphError('Add at least one "plot:" or "points:" line.', 1)
  spec.series.forEach((series, i) => {
    if (!series.color) series.color = COLORS[i % COLORS.length]
  })
  return spec
}

// ---- Scales and ticks --------------------------------------------------------------------

function niceStep(range: number, target: number): number {
  const raw = range / target
  const power = Math.pow(10, Math.floor(Math.log10(raw)))
  const fraction = raw / power
  const nice = fraction < 1.5 ? 1 : fraction < 3 ? 2 : fraction < 7 ? 5 : 10
  return nice * power
}

function ticks(from: number, to: number, target: number): { values: number[]; step: number } {
  const step = niceStep(to - from, target)
  const values: number[] = []
  for (let v = Math.ceil(from / step - 1e-9) * step; v <= to + step * 1e-9; v += step) {
    values.push(Math.abs(v) < step * 1e-9 ? 0 : v)
  }
  return { values, step }
}

function formatTick(value: number, step: number, decimal: Decimal): string {
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  let text: string
  if (Math.abs(value) >= 1e6 || (Math.abs(value) < 1e-4 && value !== 0)) {
    const [mantissa, exponent] = value.toExponential(2).split('e')
    text = `${Number(mantissa)}·10^${Number(exponent)}`
  } else {
    text = value.toFixed(Math.min(digits, 10))
  }
  text = text.replace('-', '−')
  return decimal === ',' ? text.replace('.', ',') : text
}

const SAMPLES = 600

/** Samples the functions over the x range. */
function sample(spec: GraphSpec, from: number, to: number): { x: number; y: number }[][] {
  return spec.series.map((series) => {
    if (series.kind === 'points') return series.points!.map(([x, y]) => ({ x, y }))
    const vars = { ...spec.constants }
    const out: { x: number; y: number }[] = []
    for (let i = 0; i <= SAMPLES; i++) {
      const x = from + ((to - from) * i) / SAMPLES
      vars[spec.x.variable] = x
      out.push({ x, y: series.fn!(vars) })
    }
    return out
  })
}

/** Automatic y range: all finite values, ignoring the spikes of an asymptote. */
function autoRange(values: number[]): [number, number] {
  const finite = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (finite.length === 0) return [-1, 1]
  let low = finite[0]
  let high = finite[finite.length - 1]
  const p5 = finite[Math.floor(finite.length * 0.05)]
  const p95 = finite[Math.floor(finite.length * 0.95)]
  const core = p95 - p5
  if (core > 0 && high - low > 20 * core) {
    low = Math.max(low, p5 - 2 * core)
    high = Math.min(high, p95 + 2 * core)
  }
  if (high === low) return [low - 1, high + 1]
  const pad = (high - low) * 0.05
  return [low - pad, high + pad]
}

// ---- Drawing --------------------------------------------------------------------------------

const W = 1000
const H = 620
const LEFT = 90
const RIGHT = 24
const TOP = 18
const BOTTOM = 64

function textHtml(text: string, decimal: Decimal): string {
  return text
    .split(/(\$[^$]+\$)/)
    .map((part) =>
      /^\$[^$]+\$$/.test(part) ? renderMath(part.slice(1, -1), false, { decimal }).html : escapeHtml(part)
    )
    .join('')
}

function pct(value: number, total: number): string {
  return `${((value / total) * 100).toFixed(3)}%`
}

const DASHES: Record<Dash, string> = { solid: '', dashed: ' stroke-dasharray="14 9"', dotted: ' stroke-dasharray="2 7"' }

/** Renders a parsed graph to HTML (SVG drawing + HTML text). */
export function drawGraph(spec: GraphSpec, decimal: Decimal): string {
  const pointsX = spec.series.flatMap((s) => (s.kind === 'points' ? s.points!.map((p) => p[0]) : []))
  let xFrom = spec.x.from
  let xTo = spec.x.to
  if (xFrom === undefined || xTo === undefined) {
    if (pointsX.length > 0 && spec.series.every((s) => s.kind === 'points')) {
      ;[xFrom, xTo] = autoRange(pointsX)
    } else {
      xFrom = xFrom ?? (pointsX.length ? Math.min(0, ...pointsX) : -10)
      xTo = xTo ?? (pointsX.length ? Math.max(...pointsX) : 10)
      if (xTo <= xFrom) xTo = xFrom + 1
    }
  }
  const data = sample(spec, xFrom, xTo)
  const [yFrom, yTo] =
    spec.y.from !== undefined && spec.y.to !== undefined ? [spec.y.from, spec.y.to] : autoRange(data.flat().map((p) => p.y))

  const plotW = W - LEFT - RIGHT
  const plotH = H - TOP - BOTTOM
  const sx = (x: number) => LEFT + ((x - xFrom) / (xTo - xFrom)) * plotW
  const sy = (y: number) => TOP + (1 - (y - yFrom) / (yTo - yFrom)) * plotH

  const xTicks = ticks(xFrom, xTo, 7)
  const yTicks = ticks(yFrom, yTo, 6)
  const svg: string[] = []
  const html: string[] = []

  // Grid and axes.
  if (spec.grid) {
    for (const v of xTicks.values) svg.push(`<line class="g-grid" x1="${sx(v)}" y1="${TOP}" x2="${sx(v)}" y2="${TOP + plotH}"/>`)
    for (const v of yTicks.values) svg.push(`<line class="g-grid" x1="${LEFT}" y1="${sy(v)}" x2="${LEFT + plotW}" y2="${sy(v)}"/>`)
  }
  if (yFrom < 0 && yTo > 0) svg.push(`<line class="g-zero" x1="${LEFT}" y1="${sy(0)}" x2="${LEFT + plotW}" y2="${sy(0)}"/>`)
  if (xFrom < 0 && xTo > 0) svg.push(`<line class="g-zero" x1="${sx(0)}" y1="${TOP}" x2="${sx(0)}" y2="${TOP + plotH}"/>`)
  svg.push(`<rect class="g-frame" x="${LEFT}" y="${TOP}" width="${plotW}" height="${plotH}"/>`)
  for (const v of xTicks.values) {
    svg.push(`<line class="g-tick" x1="${sx(v)}" y1="${TOP + plotH}" x2="${sx(v)}" y2="${TOP + plotH - 8}"/>`)
    html.push(`<span class="g-label g-xtick" style="left:${pct(sx(v), W)};top:${pct(TOP + plotH + 10, H)}">${formatTick(v, xTicks.step, decimal)}</span>`)
  }
  for (const v of yTicks.values) {
    svg.push(`<line class="g-tick" x1="${LEFT}" y1="${sy(v)}" x2="${LEFT + 8}" y2="${sy(v)}"/>`)
    html.push(`<span class="g-label g-ytick" style="right:${pct(W - LEFT + 10, W)};top:${pct(sy(v), H)}">${formatTick(v, yTicks.step, decimal)}</span>`)
  }

  // Curves (broken where undefined or off the chart) and points.
  svg.push(`<g clip-path="url(#clip)">`)
  // Measured points are drawn after the curves and are not clipped: a point on the frame stays whole.
  const markers: string[] = []
  data.forEach((points, i) => {
    const series = spec.series[i]
    if (series.kind === 'points') {
      for (const p of points) {
        const inside = p.x >= xFrom && p.x <= xTo && p.y >= yFrom && p.y <= yTo
        if (Number.isFinite(p.y) && inside) {
          markers.push(`<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="5.5" fill="${series.color}" stroke="#ffffff" stroke-width="1"/>`)
        }
      }
      return
    }
    const span = yTo - yFrom
    let d = ''
    let pen = false
    let previous: number | null = null
    for (const p of points) {
      const visible = Number.isFinite(p.y) && p.y > yFrom - 10 * span && p.y < yTo + 10 * span
      const jump = previous !== null && visible && Math.abs(p.y - previous) > 3 * span
      if (!visible || jump) {
        pen = false
        previous = visible ? p.y : null
        if (!visible) continue
      }
      d += `${pen ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`
      pen = true
      previous = p.y
    }
    if (d) svg.push(`<path d="${d}" fill="none" stroke="${series.color}" stroke-width="3"${DASHES[series.dash]} stroke-linejoin="round" stroke-linecap="round"/>`)
  })
  svg.push(`</g>`, ...markers)

  // Axis labels, legend, title.
  if (spec.x.label) html.push(`<span class="g-label g-xlabel" style="left:${pct(LEFT + plotW / 2, W)}">${textHtml(spec.x.label, decimal)}</span>`)
  if (spec.y.label) html.push(`<span class="g-label g-ylabel" style="top:${pct(TOP + plotH / 2, H)}">${textHtml(spec.y.label, decimal)}</span>`)
  const legendItems = spec.series.filter((s) => s.label)
  if (spec.legend && legendItems.length > 0) {
    const items = legendItems
      .map((s) => {
        const sampleSvg =
          s.kind === 'points'
            ? `<circle cx="14" cy="6" r="4.5" fill="${s.color}"/>`
            : `<line x1="0" y1="6" x2="28" y2="6" stroke="${s.color}" stroke-width="2.5"${DASHES[s.dash]}/>`
        return `<span class="g-legend-item"><svg viewBox="0 0 28 12" width="28" height="12" aria-hidden="true">${sampleSvg}</svg>${textHtml(s.label, decimal)}</span>`
      })
      .join('')
    // The legend goes in the corner of the plot that holds the fewest points of the curves.
    const corners = [
      { name: 'top-right', x: [0.62, 1], y: [0, 0.34] },
      { name: 'top-left', x: [0, 0.38], y: [0, 0.34] },
      { name: 'bottom-right', x: [0.62, 1], y: [0.66, 1] },
      { name: 'bottom-left', x: [0, 0.38], y: [0.66, 1] }
    ]
    const crowd = corners.map((corner) => {
      let count = 0
      for (const p of data.flat()) {
        if (!Number.isFinite(p.y)) continue
        const u = (p.x - xFrom) / (xTo - xFrom)
        const v = 1 - (p.y - yFrom) / (yTo - yFrom)
        if (u >= corner.x[0] && u <= corner.x[1] && v >= corner.y[0] && v <= corner.y[1]) count++
      }
      return count
    })
    const best = corners[crowd.indexOf(Math.min(...crowd))].name
    const horizontal = best.endsWith('right') ? `right:${pct(RIGHT + 12, W)}` : `left:${pct(LEFT + 12, W)}`
    const vertical = best.startsWith('top') ? `top:${pct(TOP + 12, H)}` : `bottom:${pct(BOTTOM + 12, H)}`
    html.push(`<span class="g-legend" style="${horizontal};${vertical}">${items}</span>`)
  }

  const title = spec.title ? `<figcaption class="g-title">${textHtml(spec.title, decimal)}</figcaption>` : ''
  return (
    `<div class="graph-box" style="aspect-ratio:${W}/${H}">` +
    `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(spec.title || 'Graph')}">` +
    `<defs><clipPath id="clip"><rect x="${LEFT}" y="${TOP}" width="${plotW}" height="${plotH}"/></clipPath></defs>` +
    svg.join('') +
    `</svg>${html.join('')}</div>${title}`
  )
}

const cache = new Map<string, { html: string; error: string | null }>()

/** Renders a ```graph block. Errors render as a red box naming the line. */
export function renderGraph(source: string, decimal: Decimal): { html: string; error: string | null } {
  const key = decimal + '\u0000' + source
  const cached = cache.get(key)
  if (cached) return cached
  let result: { html: string; error: string | null }
  let width = '100%'
  try {
    const spec = parseGraph(source)
    width = spec.width
    result = { html: drawGraph(spec, decimal), error: null }
  } catch (err) {
    const line = err instanceof GraphError ? err.line : 0
    const message = err instanceof Error ? err.message : String(err)
    result = {
      html:
        `<div class="math-error math-error-display graph-error">` +
        `<code class="math-error-source">graph${line ? `, line ${line}` : ''}</code>` +
        `<span class="math-error-message">${escapeHtml(message)}</span></div>`,
      error: message
    }
  }
  result = { ...result, html: result.error ? result.html : `<figure class="graph" style="width:${width}">${result.html}</figure>` }
  if (cache.size > 200) cache.clear()
  cache.set(key, result)
  return result
}
