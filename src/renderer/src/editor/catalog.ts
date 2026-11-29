/**
 * LaTeX commands offered by the autocompletion and the Symbols palette.
 * `insert` may contain fields `#1`, `#2`… that Tab moves between.
 */

export type Category =
  | 'Greek'
  | 'Operators'
  | 'Relations'
  | 'Arrows'
  | 'Calculus'
  | 'Vectors'
  | 'Units'
  | 'Structures'
  | 'Functions'
  | 'Accents'

export const CATEGORIES: Category[] = [
  'Structures',
  'Greek',
  'Operators',
  'Relations',
  'Calculus',
  'Vectors',
  'Units',
  'Arrows',
  'Functions',
  'Accents'
]

export interface LatexEntry {
  /** Command as typed, for matching: `\frac`. */
  label: string
  /** Text inserted, with `#1`, `#2`… fields. */
  insert: string
  /** Short explanation shown next to the command. */
  detail: string
  category: Category
  /** Formula shown in the palette and the completion info (default: `insert` with boxes). */
  preview?: string
  /** Show in the palette (default true). Rare variants are completion-only. */
  palette?: boolean
}

const greek = (
  names: string,
  detail: (name: string) => string = (name) => name
): LatexEntry[] =>
  names.split(' ').map((name) => ({ label: `\\${name}`, insert: `\\${name}`, detail: detail(name), category: 'Greek' }))

const plain = (category: Category, list: [string, string][], palette = true): LatexEntry[] =>
  list.map(([command, detail]) => ({ label: command, insert: command, detail, category, palette }))

const fn = (name: string, detail: string): LatexEntry => ({
  label: `\\${name}`,
  insert: `\\${name}`,
  detail,
  category: 'Functions',
  preview: `\\${name} x`
})

export const CATALOG: LatexEntry[] = [
  // ---- Structures -----------------------------------------------------------------
  { label: '\\frac', insert: '\\frac{#1}{#2}', detail: 'fraction', category: 'Structures' },
  { label: '\\dfrac', insert: '\\dfrac{#1}{#2}', detail: 'large fraction', category: 'Structures' },
  { label: '\\sqrt', insert: '\\sqrt{#1}', detail: 'square root', category: 'Structures' },
  { label: '\\sqrt[n]', insert: '\\sqrt[#1]{#2}', detail: 'n-th root', category: 'Structures' },
  { label: '^', insert: '^{#1}', detail: 'exponent', category: 'Structures', preview: 'x^{\\square}' },
  { label: '_', insert: '_{#1}', detail: 'index', category: 'Structures', preview: 'x_{\\square}' },
  { label: '\\left(', insert: '\\left( #1 \\right)', detail: 'parentheses that grow', category: 'Structures' },
  { label: '\\left[', insert: '\\left[ #1 \\right]', detail: 'brackets that grow', category: 'Structures' },
  {
    label: '\\begin{cases}',
    insert: '\\begin{cases} #1 & \\text{if } #2 \\\\ #3 & \\text{otherwise} \\end{cases}',
    detail: 'cases',
    category: 'Structures',
    preview: '\\begin{cases} a & \\text{if } x>0 \\\\ b & \\text{otherwise} \\end{cases}'
  },
  {
    label: '\\begin{aligned}',
    insert: '\\begin{aligned}\n#1 &= #2 \\\\\n  &= #3\n\\end{aligned}',
    detail: 'aligned equations',
    category: 'Structures',
    preview: '\\begin{aligned} a &= b \\\\ &= c \\end{aligned}'
  },
  {
    label: '\\begin{pmatrix}',
    insert: '\\begin{pmatrix} #1 \\\\ #2 \\\\ #3 \\end{pmatrix}',
    detail: 'column vector / matrix',
    category: 'Structures',
    preview: '\\begin{pmatrix} x \\\\ y \\\\ z \\end{pmatrix}'
  },
  { label: '\\text', insert: '\\text{#1}', detail: 'normal text inside maths', category: 'Structures', preview: '\\text{text}' },
  { label: '\\mathrm', insert: '\\mathrm{#1}', detail: 'upright letters', category: 'Structures', preview: '\\mathrm{d}' },
  { label: '\\boxed', insert: '\\boxed{#1}', detail: 'framed result', category: 'Structures', preview: '\\boxed{x = 2}' },
  { label: '\\underbrace', insert: '\\underbrace{#1}_{#2}', detail: 'brace below', category: 'Structures', preview: '\\underbrace{a+b}_{c}' },
  { label: '\\quad', insert: '\\quad', detail: 'large space', category: 'Structures', palette: false },
  { label: '\\,', insert: '\\,', detail: 'thin space', category: 'Structures', palette: false },
  { label: '\\\\', insert: '\\\\', detail: 'new line', category: 'Structures', palette: false },

  // ---- Greek ----------------------------------------------------------------------
  ...greek('alpha beta gamma delta epsilon varepsilon zeta eta theta lambda mu nu xi pi rho sigma tau phi varphi chi psi omega'),
  ...greek('Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega', (name) => `capital ${name.toLowerCase()}`),
  ...greek('iota kappa vartheta varrho upsilon').map((entry) => ({ ...entry, palette: false })),

  // ---- Operators ------------------------------------------------------------------
  ...plain('Operators', [
    ['\\times', 'times'],
    ['\\cdot', 'dot product / multiplication'],
    ['\\pm', 'plus or minus'],
    ['\\mp', 'minus or plus'],
    ['\\div', 'divided by'],
    ['\\wedge', 'cross product (French)'],
    ['\\infty', 'infinity'],
    ['\\circ', 'composition / degree'],
    ['\\ell', 'curly l (length)'],
    ['\\hbar', 'reduced Planck constant'],
    ['\\nabla', 'nabla'],
    ['\\partial', 'partial'],
    ['\\angle', 'angle']
  ]),
  ...plain(
    'Operators',
    [
      ['\\cap', 'intersection'],
      ['\\cup', 'union'],
      ['\\setminus', 'set minus']
    ],
    false
  ),

  // ---- Relations ------------------------------------------------------------------
  ...plain('Relations', [
    ['\\approx', 'approximately equal'],
    ['\\simeq', 'similar / equal to'],
    ['\\sim', 'of the order of'],
    ['\\propto', 'proportional to'],
    ['\\neq', 'not equal'],
    ['\\equiv', 'identical / congruent'],
    ['\\leq', 'less or equal'],
    ['\\geq', 'greater or equal'],
    ['\\ll', 'much less than'],
    ['\\gg', 'much greater than'],
    ['\\in', 'belongs to'],
    ['\\perp', 'perpendicular'],
    ['\\parallel', 'parallel'],
    ['\\forall', 'for all'],
    ['\\exists', 'there exists'],
    ['\\triangleq', 'defined as']
  ]),
  {
    label: '\\overset',
    insert: '\\overset{#1}{#2}',
    detail: 'symbol over a relation',
    category: 'Relations',
    preview: '\\overset{\\text{def}}{=}'
  },

  // ---- Arrows ---------------------------------------------------------------------
  ...plain('Arrows', [
    ['\\to', 'tends to'],
    ['\\rightarrow', 'right arrow'],
    ['\\leftarrow', 'left arrow'],
    ['\\Rightarrow', 'implies'],
    ['\\Leftarrow', 'is implied by'],
    ['\\Leftrightarrow', 'is equivalent to'],
    ['\\rightleftharpoons', 'equilibrium'],
    ['\\mapsto', 'maps to'],
    ['\\uparrow', 'up'],
    ['\\downarrow', 'down']
  ]),
  {
    label: '\\xrightarrow',
    insert: '\\xrightarrow{#1}',
    detail: 'arrow with a label',
    category: 'Arrows',
    preview: '\\xrightarrow{t \\to \\infty}'
  },

  // ---- Calculus -------------------------------------------------------------------
  { label: '\\dv', insert: '\\dv{#1}{#2}', detail: 'derivative d/dt', category: 'Calculus', preview: '\\dv{x}{t}' },
  { label: '\\dv[2]', insert: '\\dv[2]{#1}{#2}', detail: 'second derivative', category: 'Calculus', preview: '\\dv[2]{x}{t}' },
  { label: '\\pdv', insert: '\\pdv{#1}{#2}', detail: 'partial derivative', category: 'Calculus', preview: '\\pdv{f}{x}' },
  { label: '\\dot', insert: '\\dot{#1}', detail: 'time derivative (dot)', category: 'Calculus', preview: '\\dot{x}' },
  { label: '\\ddot', insert: '\\ddot{#1}', detail: 'second time derivative', category: 'Calculus', preview: '\\ddot{x}' },
  { label: '\\d', insert: '\\d', detail: 'upright d (dx)', category: 'Calculus', preview: '\\d x' },
  { label: '\\int', insert: '\\int_{#1}^{#2} #3 \\, \\d #4', detail: 'integral', category: 'Calculus', preview: '\\int_a^b f(x)\\,\\d x' },
  { label: '\\iint', insert: '\\iint', detail: 'double integral', category: 'Calculus' },
  { label: '\\oint', insert: '\\oint', detail: 'closed integral (circulation)', category: 'Calculus' },
  { label: '\\sum', insert: '\\sum_{#1}^{#2}', detail: 'sum', category: 'Calculus', preview: '\\sum_{i=1}^{n}' },
  { label: '\\prod', insert: '\\prod_{#1}^{#2}', detail: 'product', category: 'Calculus', preview: '\\prod_{i=1}^{n}' },
  { label: '\\lim', insert: '\\lim_{#1 \\to #2}', detail: 'limit', category: 'Calculus', preview: '\\lim_{x \\to 0}' },
  { label: '\\e', insert: '\\e', detail: 'upright e (exponential)', category: 'Calculus', preview: '\\e^{x}' },
  { label: '\\i', insert: '\\i', detail: 'upright i (complex)', category: 'Calculus', preview: '\\i' },
  { label: '\\Delta', insert: '\\Delta', detail: 'variation / Laplacian', category: 'Calculus', palette: false },

  // ---- Vectors --------------------------------------------------------------------
  { label: '\\vec', insert: '\\vec{#1}', detail: 'vector (arrow)', category: 'Vectors', preview: '\\vec{F}' },
  { label: '\\uvec', insert: '\\uvec{#1}', detail: 'unit vector', category: 'Vectors', preview: '\\uvec{x}' },
  { label: '\\norm', insert: '\\norm{#1}', detail: 'norm', category: 'Vectors', preview: '\\norm{\\vec{v}}' },
  { label: '\\abs', insert: '\\abs{#1}', detail: 'absolute value', category: 'Vectors', preview: '\\abs{x}' },
  { label: '\\cdot', insert: '\\vec{#1} \\cdot \\vec{#2}', detail: 'dot product', category: 'Vectors', preview: '\\vec{u} \\cdot \\vec{v}', palette: true },
  { label: '\\wedge', insert: '\\vec{#1} \\wedge \\vec{#2}', detail: 'cross product', category: 'Vectors', preview: '\\vec{u} \\wedge \\vec{v}' },
  { label: '\\overrightarrow', insert: '\\overrightarrow{#1}', detail: 'arrow over several letters', category: 'Vectors', preview: '\\overrightarrow{AB}', palette: false },
  { label: '\\hat', insert: '\\hat{#1}', detail: 'hat', category: 'Vectors', preview: '\\hat{u}' },
  { label: '\\nabla', insert: '\\vec{\\nabla}', detail: 'nabla operator', category: 'Vectors', preview: '\\vec{\\nabla}' },
  { label: '\\mathbf', insert: '\\mathbf{#1}', detail: 'bold (vector)', category: 'Vectors', preview: '\\mathbf{F}', palette: false },

  // ---- Units ----------------------------------------------------------------------
  { label: '\\SI', insert: '\\SI{#1}{#2}', detail: 'value with unit', category: 'Units', preview: '\\SI{9,81}{m.s^-2}' },
  { label: '\\num', insert: '\\num{#1}', detail: 'number (6.02e23)', category: 'Units', preview: '\\num{6.02e23}' },
  { label: '\\unit', insert: '\\unit{#1}', detail: 'unit alone', category: 'Units', preview: '\\unit{kg.m^2}' },
  { label: '\\SI deg', insert: '\\SI{#1}{deg}', detail: 'angle in degrees', category: 'Units', preview: '\\SI{30}{deg}' },
  { label: '\\SI degC', insert: '\\SI{#1}{degC}', detail: 'degrees Celsius', category: 'Units', preview: '\\SI{20}{degC}' },
  { label: '\\SI ohm', insert: '\\SI{#1}{ohm}', detail: 'ohms', category: 'Units', preview: '\\SI{100}{ohm}' },
  { label: '\\SI uF', insert: '\\SI{#1}{uF}', detail: 'micro- (u prefix)', category: 'Units', preview: '\\SI{10}{uF}' },

  // ---- Functions ------------------------------------------------------------------
  fn('sin', 'sine'),
  fn('cos', 'cosine'),
  fn('tan', 'tangent'),
  fn('arcsin', 'arcsine'),
  fn('arccos', 'arccosine'),
  fn('arctan', 'arctangent'),
  fn('ln', 'natural logarithm'),
  fn('log', 'logarithm'),
  fn('exp', 'exponential'),
  fn('sinh', 'hyperbolic sine'),
  fn('cosh', 'hyperbolic cosine'),
  fn('tanh', 'hyperbolic tangent'),

  // ---- Accents --------------------------------------------------------------------
  { label: '\\bar', insert: '\\bar{#1}', detail: 'bar (mean, conjugate)', category: 'Accents', preview: '\\bar{x}' },
  { label: '\\overline', insert: '\\overline{#1}', detail: 'long bar', category: 'Accents', preview: '\\overline{AB}' },
  { label: '\\tilde', insert: '\\tilde{#1}', detail: 'tilde', category: 'Accents', preview: '\\tilde{x}' },
  { label: '\\underline', insert: '\\underline{#1}', detail: 'underline (complex amplitude)', category: 'Accents', preview: '\\underline{E}' },
  { label: '\\mathcal', insert: '\\mathcal{#1}', detail: 'calligraphic', category: 'Accents', preview: '\\mathcal{E}' },
  { label: '\\mathbb', insert: '\\mathbb{#1}', detail: 'blackboard (ℝ, ℂ)', category: 'Accents', preview: '\\mathbb{R}' }
]

/**
 * Converts `#1`… fields into a CodeMirror snippet template. A final empty field puts the
 * cursor after the inserted text, and is where Tab goes after the last field.
 */
export function toSnippet(insert: string): string {
  return insert.replace(/\\([{}])/g, '\\\\$1').replace(/#(\d)/g, '${$1}') + '${}'
}

/** Formula drawn for an entry: its preview, or the inserted text with empty boxes. */
export function previewOf(entry: LatexEntry): string {
  return entry.preview ?? entry.insert.replace(/#\d/g, '\\square')
}
