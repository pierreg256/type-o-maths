import { describe, expect, it } from 'vitest'
import { compile, evaluateConstant } from '@render/expr'

const run = (text: string, vars: Record<string, number> = {}) => compile(text, new Set(Object.keys(vars)))(vars)

describe('expressions', () => {
  it('follows the usual precedence', () => {
    expect(run('1 + 2*3')).toBe(7)
    expect(run('2^3^2')).toBe(512)
    expect(run('-2^2')).toBe(-4)
    expect(run('(1+2)*3')).toBe(9)
    expect(run('9.81*t^2/2', { t: 2 })).toBeCloseTo(19.62)
    expect(run('1e3 + .5')).toBe(1000.5)
  })

  it('understands implicit multiplication', () => {
    expect(run('2t', { t: 3 })).toBe(6)
    expect(run('2 pi', {})).toBeCloseTo(2 * Math.PI)
    expect(run('3(x+1)', { x: 1 })).toBe(6)
    expect(run('2 sin(x)', { x: Math.PI / 2 })).toBeCloseTo(2)
    expect(run('a b', { a: 2, b: 5 })).toBe(10)
  })

  it('has the usual functions and constants', () => {
    expect(run('ln(e)')).toBeCloseTo(1)
    expect(run('log(1000)')).toBeCloseTo(3)
    expect(run('sqrt(16) + abs(-2)')).toBe(6)
    expect(run('max(1, 5, 3)')).toBe(5)
    expect(run('atan2(1, 1)')).toBeCloseTo(Math.PI / 4)
    expect(run('π')).toBeCloseTo(Math.PI)
    expect(run('2×3 − 1')).toBe(5)
    expect(run('ω t', { ω: 2, t: 3 })).toBe(6)
  })

  it('explains mistakes', () => {
    expect(() => run('2 * ')).toThrow('ends too early')
    expect(() => run('sin x', { x: 1 })).toThrow('sin needs parentheses')
    expect(() => run('k*x', { x: 1 })).toThrow('Unknown name "k"')
    expect(() => run('(1 + 2')).toThrow('Expected ")"')
    expect(() => run('1 $ 2')).toThrow('Unexpected character "$"')
    expect(() => run('atan2(1)')).toThrow('atan2() takes 2 arguments')
  })

  it('evaluates bounds with constants', () => {
    expect(evaluateConstant('2*T', { T: 1.5 })).toBe(3)
    expect(() => evaluateConstant('1/0', {})).toThrow('not a finite number')
  })
})
