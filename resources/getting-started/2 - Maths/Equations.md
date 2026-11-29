---
title: Equations
---

## In a sentence

Put the formula between single dollars: the kinetic energy is $E_c = \frac{1}{2} m v^2$.

## On its own line

Put it between double dollars:

$$
\vec{p} = m \, \vec{v}
$$

## Numbered equations

Give the equation a label after the closing dollars, then cite it anywhere with `@`:

$$
\sum \vec{F} = m \, \vec{a}
$$ {#eq:newton}

$$
E_m = E_c + E_p
$$ {#eq:energy}

Newton's second law @eq:newton and the mechanical energy @eq:energy are numbered
automatically, in order.

## Mistakes

A formula with a mistake is shown in red with an explanation, and the rest of the
page stays readable. **Try it:** remove a closing brace `}` in the first formula,
then put it back.

## Aligned steps

$$
\begin{aligned}
v(t) &= v_0 - g t \\
z(t) &= z_0 + v_0 t - \frac{1}{2} g t^2
\end{aligned}
$$
