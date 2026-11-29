/** Document shown on first launch, when no file has been opened yet. */
export const WELCOME_DOCUMENT = `---
title: Welcome to Type-o-maths
subtitle: Physics exercises in Markdown and LaTeX
date: today
---

Try changing the exponent in $E = mc^2$ on the left. The result updates on the right.

## Maths

Inline maths goes between single dollars: $E = mc^2$.
Display maths goes between double dollars:

$$ z(t) = \\frac{1}{2} g t^2 + v_0 t + z_0 $$


## Help while typing

- Type \`\\fr\` and pick \`\\frac\` in the list: **Tab** jumps from one box to the next.
- Click **Symbols** (bottom right, or ⌘⇧P / Ctrl+Shift+P) to insert Greek letters,
  vectors, derivatives, units… without knowing the commands.
- **Insert → Inline Math** (⌘M / Ctrl+M) puts \`$…$\` around the selection.

## Physics notation

- Units: $g = \\SI{9.81}{m.s^-2}$, $c = \\SI{299792458}{m/s}$, $\\SI{20}{degC}$, $\\SI{10}{uF}$.
- Numbers: $N_A = \\num{6.02e23}\\ \\unit{mol^-1}$.
- Vectors: $\\vec{F}$, $\\vec{AB}$, $\\uvec{x}$, $\\norm{\\vec{v}}$.
- Derivatives: $\\dv{x}{t}$, $\\dv[2]{x}{t}$, $\\pdv{T}{x}$.

## Graphs

Plot functions and measurements with a \`graph\` block (**Insert → Graph**):

\`\`\`graph
g = 9.81
x: t from 0 to 2, label "t (s)"
y: label "$z$ (m)"
plot: g t^2 / 2, label "$z(t) = \\frac{1}{2} g t^2$"
points: (0.5, 1.3) (1, 4.8) (1.5, 11.2) (2, 19.4), label "measures"
\`\`\`

## Exercise 1 — Free fall

A ball is dropped from a height $h = \\SI{20}{m}$ without initial speed.

1. Write Newton's second law:
   $$
   m \\dv{\\vec{v}}{t} = \\sum \\vec{F}
   $$ {#eq:newton}
2. Using @eq:newton, show that the fall lasts $t_f = \\sqrt{\\dfrac{2h}{g}}$.
3. Compute $t_f$ with $g = \\SI{9.81}{m.s^-2}$.

> **Tip:** use *File → Save* (⌘S / Ctrl+S) once, then every change is saved automatically.
> *File → Export PDF* (⌘E / Ctrl+E) creates the PDF.
`
