/**
 * Physics notation on top of KaTeX.
 *
 * Simple macros are plain KaTeX macros. Commands with optional arguments or real parsing
 * (`\SI`, `\unit`, `\num`, `\dv`, `\pdv`) are expanded here, before KaTeX sees the formula.
 */

export type Decimal = ',' | '.'

/** One-to-one macros, passed to KaTeX. */
export const PHYSICS_MACROS: Record<string, string> = {
  // French convention: the arrow covers the whole name (\vec{AB}).
  '\\vec': '\\overrightarrow{#1}',
  '\\uvec': '\\overrightarrow{u_{#1}}',
  '\\norm': '\\left\\lVert #1 \\right\\rVert',
  '\\abs': '\\left\\lvert #1 \\right\\rvert',
  '\\e': '\\mathrm{e}',
  '\\i': '\\mathrm{i}',
  '\\d': '\\mathrm{d}'
}

/** Error with a message meant for the student, shown in the red error box. */
export class NotationError extends Error {}

const EXPANDED = /\\(SI|unit|num|dv|pdv)(?![a-zA-Z])/g

/** Reads `{…}` (balanced) at `pos`, skipping spaces. Returns null if there is no group. */
function readGroup(src: string, pos: number): { content: string; end: number } | null {
  let i = pos
  while (src[i] === ' ') i++
  if (src[i] !== '{') return null
  let depth = 0
  for (let j = i; j < src.length; j++) {
    const c = src[j]
    if (c === '\\') {
      j++
      continue
    }
    if (c === '{') depth++
    else if (c === '}' && --depth === 0) return { content: src.slice(i + 1, j), end: j + 1 }
  }
  throw new NotationError('Missing } to close a group.')
}

/** Reads `[…]` at `pos`, skipping spaces. */
function readOptional(src: string, pos: number): { content: string; end: number } | null {
  let i = pos
  while (src[i] === ' ') i++
  if (src[i] !== '[') return null
  const close = src.indexOf(']', i)
  if (close === -1) throw new NotationError('Missing ] after an optional argument.')
  return { content: src.slice(i + 1, close), end: close + 1 }
}

function groupDigits(digits: string, fromLeft: boolean): string {
  if (digits.length < 5) return digits
  const parts: string[] = []
  if (fromLeft) {
    for (let i = 0; i < digits.length; i += 3) parts.push(digits.slice(i, i + 3))
  } else {
    for (let i = digits.length; i > 0; i -= 3) parts.unshift(digits.slice(Math.max(0, i - 3), i))
  }
  return parts.join('\\,')
}

const NUMBER = /^([+-]?)(\d*)(?:[.,](\d+))?(?:\s*(?:[eE]|\\times\s*10\^)\s*\{?([+-]?\d+)\}?)?$/

function formatPlainNumber(text: string, decimal: Decimal): string | null {
  const match = NUMBER.exec(text.trim())
  if (!match) return null
  const [, sign, intPart, fracPart, exponent] = match
  if (!intPart && !fracPart && !exponent) return null
  let mantissa = ''
  if (intPart || fracPart) {
    mantissa = groupDigits(intPart || '0', false)
    if (fracPart) mantissa += (decimal === ',' ? '{,}' : '.') + groupDigits(fracPart, true)
  }
  const signText = sign === '-' ? '-' : sign === '+' ? '+' : ''
  if (exponent === undefined) return signText + mantissa
  const power = `10^{${Number(exponent)}}`
  return signText + (mantissa ? `${mantissa} \\times ${power}` : power)
}

/**
 * `\num{6.02e23}` → 6,02 × 10²³. Accepts `,` or `.` as decimal separator, `e` exponents,
 * and an uncertainty with `+-` or `\pm`. Anything else is kept as written.
 */
export function formatNumber(text: string, decimal: Decimal): string {
  const parts = text.split(/\+-|\\pm/)
  if (parts.length === 2) {
    const value = formatPlainNumber(parts[0], decimal)
    const uncertainty = formatPlainNumber(parts[1], decimal)
    if (value !== null && uncertainty !== null) return `${value} \\pm ${uncertainty}`
  }
  return formatPlainNumber(text, decimal) ?? text.trim()
}

/** Unit symbols that are not written as typed. */
const UNIT_SYMBOLS: Record<string, string> = {
  ohm: '\\Omega',
  Ohm: '\\Omega',
  deg: '^{\\circ}',
  degC: '{}^{\\circ}\\mathrm{C}',
  '%': '\\%',
  arcmin: "'",
  arcsec: "''"
}

/** Units that may follow the `u` (micro) prefix: `uF` → µF. */
const MICRO_UNITS = new Set(['m', 's', 'g', 'A', 'V', 'F', 'H', 'L', 'mol', 'J', 'W', 'C', 'T', 'Pa', 'N'])

function formatUnitSymbol(symbol: string): string {
  if (symbol in UNIT_SYMBOLS) return UNIT_SYMBOLS[symbol]
  // Prefixed ohms: kohm → kΩ, Mohm → MΩ, mohm → mΩ, uohm → µΩ.
  const ohm = /^([kMmGu])[oO]hm$/.exec(symbol)
  if (ohm) return ohm[1] === 'u' ? '\\mu\\Omega' : `\\mathrm{${ohm[1]}}\\Omega`
  if (symbol.includes('\\')) return symbol
  if (symbol.startsWith('µ')) return `\\mu\\mathrm{${symbol.slice(1)}}`
  if (symbol.length > 1 && symbol[0] === 'u' && MICRO_UNITS.has(symbol.slice(1))) {
    return `\\mu\\mathrm{${symbol.slice(1)}}`
  }
  return `\\mathrm{${symbol}}`
}

function formatUnitFactor(token: string, negate: boolean): string {
  const match = /^(.+?)(?:\^\{?([+-]?\d+(?:[.,]\d+)?)\}?)?$/.exec(token)
  if (!match) throw new NotationError(`Cannot read the unit "${token}".`)
  const [, symbol, exponent] = match
  let power = exponent === undefined ? (negate ? -1 : 1) : Number(exponent.replace(',', '.'))
  if (negate && exponent !== undefined) power = -power
  const base = formatUnitSymbol(symbol)
  return power === 1 ? base : `${base}^{${power}}`
}

function splitFactors(text: string): string[] {
  return text
    .replace(/[()]/g, ' ')
    .split(/[.*\s]+|\\cdot/)
    .filter((token) => token !== '')
}

/**
 * `\unit{m.s^-2}` or `\unit{m/s^2}` → m·s⁻². Factors are separated by `.`, `*` or spaces;
 * everything after `/` goes to the denominator (written with negative powers).
 */
export function formatUnit(text: string): string {
  const trimmed = text.trim()
  if (trimmed === '') throw new NotationError('The unit is empty.')
  const [numerator, ...denominators] = trimmed.split('/')
  const factors = [
    ...splitFactors(numerator).map((token) => formatUnitFactor(token, false)),
    ...denominators.flatMap((part) => splitFactors(part).map((token) => formatUnitFactor(token, true)))
  ]
  return factors.join('\\cdot ')
}

function derivative(kind: 'dv' | 'pdv', order: string | null, args: string[]): string {
  const d = kind === 'dv' ? '\\mathrm{d}' : '\\partial'
  const n = order?.trim()
  const power = n && n !== '1' ? `^{${n}}` : ''
  if (args.length === 1) return `\\frac{${d}${power}}{${d} ${args[0]}${power}}`
  if (args.length === 3 && kind === 'pdv') {
    return `\\frac{\\partial^{2} ${args[0]}}{\\partial ${args[1]} \\, \\partial ${args[2]}}`
  }
  return `\\frac{${d}${power} ${args[0]}}{${d} ${args[1]}${power}}`
}

/** Expands `\SI`, `\unit`, `\num`, `\dv` and `\pdv` (recursively inside their arguments). */
export function expandPhysics(source: string, decimal: Decimal = ','): string {
  if (!source.includes('\\')) return source
  let out = ''
  let last = 0
  EXPANDED.lastIndex = 0
  for (let match = EXPANDED.exec(source); match; match = EXPANDED.exec(source)) {
    const name = match[1]
    let pos = match.index + match[0].length
    out += source.slice(last, match.index)

    let replacement: string
    if (name === 'num' || name === 'unit') {
      const arg = readGroup(source, pos)
      if (!arg) throw new NotationError(`\\${name} needs its value between braces: \\${name}{…}.`)
      pos = arg.end
      replacement = name === 'num' ? formatNumber(arg.content, decimal) : formatUnit(arg.content)
    } else if (name === 'SI') {
      const value = readGroup(source, pos)
      const unit = value && readGroup(source, value.end)
      if (!value || !unit) throw new NotationError('\\SI needs a value and a unit: \\SI{9,81}{m.s^-2}.')
      pos = unit.end
      const unitTex = formatUnit(unit.content)
      const space = unit.content.trim() === 'deg' ? '' : '\\,'
      replacement = `${formatNumber(value.content, decimal)}${space}${unitTex}`
    } else {
      const order = readOptional(source, pos)
      if (order) pos = order.end
      const args: string[] = []
      for (let group = readGroup(source, pos); group && args.length < 3; group = readGroup(source, pos)) {
        args.push(expandPhysics(group.content, decimal))
        pos = group.end
      }
      if (args.length === 0) {
        throw new NotationError(`\\${name} needs at least one argument: \\${name}{x}{t}.`)
      }
      replacement = derivative(name as 'dv' | 'pdv', order?.content ?? null, args)
    }
    out += `{${replacement}}`
    last = pos
    EXPANDED.lastIndex = pos
  }
  return out + source.slice(last)
}
