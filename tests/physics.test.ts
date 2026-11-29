import { describe, expect, it } from 'vitest'
import { expandPhysics, formatNumber, formatUnit } from '@render/physics'
import { renderMath } from '@render/math'

describe('formatNumber', () => {
  it('uses the decimal comma by default and accepts both separators', () => {
    expect(formatNumber('9.81', ',')).toBe('9{,}81')
    expect(formatNumber('9,81', ',')).toBe('9{,}81')
    expect(formatNumber('9,81', '.')).toBe('9.81')
  })

  it('writes powers of ten', () => {
    expect(formatNumber('6.02e23', ',')).toBe('6{,}02 \\times 10^{23}')
    expect(formatNumber('1,6e-19', ',')).toBe('1{,}6 \\times 10^{-19}')
    expect(formatNumber('e-3', ',')).toBe('10^{-3}')
    expect(formatNumber('-3', ',')).toBe('-3')
  })

  it('groups digits by three from five digits on', () => {
    expect(formatNumber('1234', ',')).toBe('1234')
    expect(formatNumber('299792458', ',')).toBe('299\\,792\\,458')
    expect(formatNumber('3.14159', ',')).toBe('3{,}141\\,59')
  })

  it('handles uncertainties and leaves other input alone', () => {
    expect(formatNumber('1.2 +- 0.1', ',')).toBe('1{,}2 \\pm 0{,}1')
    expect(formatNumber('\\pi', ',')).toBe('\\pi')
  })
})

describe('formatUnit', () => {
  it('writes products with a centred dot and powers', () => {
    expect(formatUnit('m.s^-2')).toBe('\\mathrm{m}\\cdot \\mathrm{s}^{-2}')
    expect(formatUnit('kg m^2 s^-2')).toBe('\\mathrm{kg}\\cdot \\mathrm{m}^{2}\\cdot \\mathrm{s}^{-2}')
  })

  it('turns a denominator into negative powers', () => {
    expect(formatUnit('m/s^2')).toBe('\\mathrm{m}\\cdot \\mathrm{s}^{-2}')
    expect(formatUnit('J/(mol.K)')).toBe('\\mathrm{J}\\cdot \\mathrm{mol}^{-1}\\cdot \\mathrm{K}^{-1}')
  })

  it('knows special symbols and the micro prefix', () => {
    expect(formatUnit('ohm')).toBe('\\Omega')
    expect(formatUnit('kohm')).toBe('\\mathrm{k}\\Omega')
    expect(formatUnit('Mohm')).toBe('\\mathrm{M}\\Omega')
    expect(formatUnit('degC')).toBe('{}^{\\circ}\\mathrm{C}')
    expect(formatUnit('uF')).toBe('\\mu\\mathrm{F}')
    expect(formatUnit('µm')).toBe('\\mu\\mathrm{m}')
  })
})

describe('expandPhysics', () => {
  it('expands \\SI with a thin space', () => {
    expect(expandPhysics('g = \\SI{9,81}{m.s^-2}')).toBe('g = {9{,}81\\,\\mathrm{m}\\cdot \\mathrm{s}^{-2}}')
    expect(expandPhysics('\\SI{90}{deg}')).toBe('{90^{\\circ}}')
  })

  it('expands derivatives like the physics package', () => {
    expect(expandPhysics('\\dv{x}{t}')).toBe('{\\frac{\\mathrm{d} x}{\\mathrm{d} t}}')
    expect(expandPhysics('\\dv[2]{x}{t}')).toBe('{\\frac{\\mathrm{d}^{2} x}{\\mathrm{d} t^{2}}}')
    expect(expandPhysics('\\dv{t}')).toBe('{\\frac{\\mathrm{d}}{\\mathrm{d} t}}')
    expect(expandPhysics('\\pdv{f}{x}{y}')).toBe('{\\frac{\\partial^{2} f}{\\partial x \\, \\partial y}}')
  })

  it('expands nested commands and leaves the rest alone', () => {
    expect(expandPhysics('\\dv{\\vec{v}}{t} = \\vec{a}')).toBe(
      '{\\frac{\\mathrm{d} \\vec{v}}{\\mathrm{d} t}} = \\vec{a}'
    )
    expect(expandPhysics('\\numberwithin \\units')).toBe('\\numberwithin \\units')
  })

  it('explains missing arguments', () => {
    expect(() => expandPhysics('\\SI{3}')).toThrow('\\SI needs a value and a unit')
    expect(() => expandPhysics('\\dv')).toThrow('\\dv needs at least one argument')
  })
})

describe('renderMath with physics notation', () => {
  it('renders every macro without error', () => {
    for (const tex of [
      '\\vec{F} = m\\vec{a}',
      '\\uvec{x}',
      '\\norm{\\vec{v}}',
      '\\abs{x}',
      '\\e^{\\i\\omega t}',
      '\\int f(x) \\d x',
      '\\SI{9,81}{m.s^-2}',
      '\\num{6.02e23}',
      '\\unit{kg.m^2}',
      '\\pdv[2]{f}{x}'
    ]) {
      expect(renderMath(tex, false).error, tex).toBeNull()
    }
  })

  it('shows notation errors in the error box', () => {
    const result = renderMath('\\SI{3}', false)
    expect(result.error).toContain('\\SI needs a value and a unit')
    expect(result.html).toContain('math-error')
  })

  it('adds an equation number', () => {
    expect(renderMath('x = 1', true, { tag: '3' }).html).toContain('(3)')
  })
})
