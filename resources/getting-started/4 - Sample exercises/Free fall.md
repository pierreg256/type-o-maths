---
title: Free fall without friction
subtitle: Exercise — mechanics
---

A ball of mass $m = \SI{50}{g}$ is dropped without initial speed from a height
$h = \SI{20}{m}$. We take $g = \SI{9.81}{m.s^-2}$ and neglect air resistance.
The axis $(Oz)$ points downwards, with $O$ the starting point.

## Questions

1. Apply Newton's second law to the ball in the Earth's frame.
2. Deduce the acceleration, then show that
   $$
   z(t) = \frac{1}{2} g t^2
   $$ {#eq:position}
3. Using @eq:position, find the duration $t_f$ of the fall, then its numerical value.
4. Compute the speed $v_f$ when the ball reaches the ground.

## Answers

1. The only force is the weight: $\sum \vec{F} = m \vec{g}$, so $m \vec{a} = m \vec{g}$.
2. Hence $\dv[2]{z}{t} = g$. Integrating twice with $v(0) = 0$ and $z(0) = 0$
   gives @eq:position.
3. $z(t_f) = h$ gives
   $$
   t_f = \sqrt{\frac{2h}{g}} = \sqrt{\frac{2 \times 20}{9{,}81}} \approx \SI{2.02}{s}
   $$
4. $v_f = g \, t_f = \sqrt{2 g h} \approx \SI{19.8}{m.s^-1}$.

```graph
title: Position and speed of the ball
g = 9.81
x: t from 0 to 2.02, label "t (s)"
plot: g t^2 / 2, label "$z(t)$ (m)"
plot: g t, label "$v(t)$ (m/s)", dashed
```
