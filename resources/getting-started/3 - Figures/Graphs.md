---
title: Graphs
---

## A function

A `graph` block draws curves. Each line gives one piece of information:

```graph
title: Charging a capacitor
tau = 2
x: t from 0 to 10, label "t (s)"
y: label "$u_C / E$"
plot: 1 - exp(-t/tau), label "$1 - \e^{-t/\tau}$"
plot: 0.63, label "63 %", dashed, color gray
```

- `tau = 2` defines a constant used in the formulas;
- `x:` names the variable, its range and its label;
- each `plot:` draws a function, with an optional label, `dashed` or `dotted` line,
  and `color` (blue, red, green, purple, orange, teal, black, gray).

**Try it:** set `tau = 1`, or add a line `plot: exp(-t/tau), label "discharge"`.

## Measurements

`points:` places measured values, here compared with a model:

```graph
title: Simple pendulum
g = 9.81
x: L from 0 to 1.2, label "$L$ (m)"
y: from 0 to 2.5, label "$T$ (s)"
plot: 2 pi sqrt(L/g), label "$T = 2\pi\sqrt{L/g}$"
points: (0.2, 0.92) (0.4, 1.25) (0.6, 1.57) (0.8, 1.78) (1.0, 2.02), label "measures"
```

Formulas use `*` or a space for multiplication (`2 pi sqrt(L/g)`), `^` for powers,
and the usual functions: `sin`, `cos`, `exp`, `ln`, `sqrt`… Write decimals with a
point inside graphs; the axes still show commas.
