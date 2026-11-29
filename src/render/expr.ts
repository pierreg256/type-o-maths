/**
 * A small, safe expression language for graphs: numbers, variables, + - * / ^, parentheses,
 * implicit multiplication (`2t`, `2 pi f t`, `3(x+1)`) and the usual functions. Expressions
 * are compiled to plain functions; nothing is ever evaluated as JavaScript.
 */

export class ExpressionError extends Error {}

export type Compiled = (vars: Record<string, number>) => number

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  atan2: Math.atan2,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  log10: Math.log10,
  log2: Math.log2,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  sign: Math.sign,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  min: Math.min,
  max: Math.max,
  pow: Math.pow
}

const ARITY: Record<string, [number, number]> = { atan2: [2, 2], pow: [2, 2], min: [1, 20], max: [1, 20] }

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E }

type Token =
  | { type: 'num'; value: number; pos: number }
  | { type: 'id'; value: string; pos: number }
  | { type: 'op'; value: string; pos: number }

function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (/\s/.test(c)) {
      i++
    } else if (/[0-9.]/.test(c)) {
      const match = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(text.slice(i))
      if (!match) throw new ExpressionError(`Cannot read the number at "${text.slice(i, i + 6)}".`)
      tokens.push({ type: 'num', value: Number(match[0]), pos: i })
      i += match[0].length
    } else if (/[A-Za-z_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u0370-\u03FF]/.test(c)) {
      const match = /^[A-Za-z_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u0370-\u03FF][A-Za-z0-9_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u0370-\u03FF]*/.exec(text.slice(i))!
      tokens.push({ type: 'id', value: match[0] === 'π' ? 'pi' : match[0], pos: i })
      i += match[0].length
    } else if ('+-*/^(),×·−'.includes(c)) {
      const op = c === '×' || c === '·' ? '*' : c === '−' ? '-' : c
      tokens.push({ type: 'op', value: op, pos: i })
      i++
    } else {
      throw new ExpressionError(`Unexpected character "${c}".`)
    }
  }
  return tokens
}

/**
 * Compiles an expression. `known` lists the names that may appear (variables and
 * constants); unknown names are reported at compile time, with a hint.
 */
export function compile(text: string, known: Set<string>): Compiled {
  const tokens = tokenize(text)
  let index = 0
  const peek = () => tokens[index]
  const isOp = (value: string) => peek()?.type === 'op' && peek()!.value === value

  function expect(value: string): void {
    if (!isOp(value)) throw new ExpressionError(`Expected "${value}" in "${text}".`)
    index++
  }

  function expression(): Compiled {
    let left = term()
    while (isOp('+') || isOp('-')) {
      const op = tokens[index++].value
      const right = term()
      const l = left
      left = op === '+' ? (v) => l(v) + right(v) : (v) => l(v) - right(v)
    }
    return left
  }

  /** Can the next token start a factor (implicit multiplication)? */
  function startsFactor(): boolean {
    const token = peek()
    return !!token && (token.type === 'num' || token.type === 'id' || (token.type === 'op' && token.value === '('))
  }

  function term(): Compiled {
    let left = unary()
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = tokens[index++].value
        const right = unary()
        const l = left
        left = op === '*' ? (v) => l(v) * right(v) : (v) => l(v) / right(v)
      } else if (startsFactor()) {
        const right = power()
        const l = left
        left = (v) => l(v) * right(v)
      } else {
        return left
      }
    }
  }

  function unary(): Compiled {
    if (isOp('-')) {
      index++
      const operand = unary()
      return (v) => -operand(v)
    }
    if (isOp('+')) {
      index++
      return unary()
    }
    return power()
  }

  function power(): Compiled {
    const base = primary()
    if (isOp('^')) {
      index++
      const exponent = unary()
      return (v) => Math.pow(base(v), exponent(v))
    }
    return base
  }

  function primary(): Compiled {
    const token = peek()
    if (!token) throw new ExpressionError(`"${text}" ends too early.`)
    if (token.type === 'num') {
      index++
      const value = token.value
      return () => value
    }
    if (token.type === 'op' && token.value === '(') {
      index++
      const inner = expression()
      expect(')')
      return inner
    }
    if (token.type === 'id') {
      index++
      const name = token.value
      if (name in FUNCTIONS && isOp('(')) {
        index++
        const args: Compiled[] = []
        if (!isOp(')')) {
          args.push(expression())
          while (isOp(',')) {
            index++
            args.push(expression())
          }
        }
        expect(')')
        const [minArgs, maxArgs] = ARITY[name] ?? [1, 1]
        if (args.length < minArgs || args.length > maxArgs) {
          throw new ExpressionError(`${name}() takes ${minArgs === maxArgs ? minArgs : `${minArgs} or more`} argument${maxArgs > 1 ? 's' : ''}.`)
        }
        const fn = FUNCTIONS[name]
        if (args.length === 1) {
          const a = args[0]
          return (v) => fn(a(v))
        }
        return (v) => fn(...args.map((arg) => arg(v)))
      }
      if (name in FUNCTIONS) throw new ExpressionError(`${name} needs parentheses: ${name}(…).`)
      if (known.has(name)) return (v) => v[name]
      if (name in CONSTANTS) {
        const value = CONSTANTS[name]
        return () => value
      }
      throw new ExpressionError(
        `Unknown name "${name}". Define it on its own line (${name} = 9.81) or write a multiplication with *.`
      )
    }
    throw new ExpressionError(`Unexpected "${token.value}" in "${text}".`)
  }

  const compiled = expression()
  if (index < tokens.length) throw new ExpressionError(`Unexpected "${tokens[index].value}" in "${text}".`)
  return compiled
}

/** Evaluates a constant expression (no variable), e.g. a bound of the x axis. */
export function evaluateConstant(text: string, constants: Record<string, number>): number {
  const value = compile(text, new Set(Object.keys(constants)))(constants)
  if (!Number.isFinite(value)) throw new ExpressionError(`"${text}" is not a finite number.`)
  return value
}
