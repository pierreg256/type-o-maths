---
title: Charging a capacitor
subtitle: Exercise — electrokinetics
---

A capacitor of capacitance $C = \SI{100}{uF}$, initially uncharged, is connected at
$t = 0$ to a generator of voltage $E = \SI{5}{V}$ through a resistor
$R = \SI{10}{kohm}$.

## Questions

1. Show that the voltage $u_C$ across the capacitor obeys
   $$
   \tau \dv{u_C}{t} + u_C = E \quad \text{with} \quad \tau = RC
   $$ {#eq:rc}
2. Solve @eq:rc and give $u_C(t)$.
3. Compute $\tau$. How long does the capacitor take to reach $\SI{99}{\%}$ of $E$?

## Answers

1. The law of meshes gives $E = R i + u_C$ and $i = C \dv{u_C}{t}$, hence @eq:rc.
2. $u_C(t) = E \left( 1 - \e^{-t/\tau} \right)$.
3. $\tau = RC = 10^4 \times 10^{-4} = \SI{1}{s}$. $u_C = 0{,}99 \, E$ when
   $t = \tau \ln 100 \approx 4{,}6 \, \tau \approx \SI{4.6}{s}$.

```graph
E = 5
tau = 1
x: t from 0 to 6, label "t (s)"
y: from 0 to 5.5, label "$u_C$ (V)"
plot: E (1 - exp(-t/tau)), label "$u_C(t)$"
plot: E, label "$E$", dotted, color gray
points: (1, 3.1) (2, 4.4) (3, 4.7) (4, 4.9), label "measures"
```
