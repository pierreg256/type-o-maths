/** Document shown on first launch, when no file has been opened yet. */
export const WELCOME_DOCUMENT = `---
title: Welcome to Type-o-maths
subtitle: Physics exercises in Markdown and LaTeX
date: today
---

The block between the two \`---\` lines at the top sets the title, author, date,
header and footer of the PDF. Try adding a line \`author: Your Name\`.

Write on the left, see the result on the right. Every change appears **instantly**.

## Maths

Inline maths goes between single dollars: $E = mc^2$.

Display maths goes between double dollars:

$$
\\sum \\vec{F} = m \\, \\vec{a}
$$

$$ z(t) = \\frac{1}{2} g t^2 + v_0 t + z_0 $$

A mistake shows up in red without breaking the rest: $\\frac{1}{2$

## Exercise 1 — Free fall

A ball is dropped from a height $h = 20\\ \\mathrm{m}$ without initial speed.

1. Write Newton's second law.
2. Show that the fall lasts $t_f = \\sqrt{\\dfrac{2h}{g}}$.
3. Compute $t_f$ with $g = 9{,}81\\ \\mathrm{m \\cdot s^{-2}}$.

> **Tip:** use *File → Save* (⌘S / Ctrl+S) once, then every change is saved automatically.
> *File → Export PDF* (⌘E / Ctrl+E) creates the PDF.
`
