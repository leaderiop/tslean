import * as p from "./p007-min-max.ts"
for (const xs of [[], [NaN], [1, NaN, 3], [-0, 0], [0, -0], [1.5, 2.5], [Infinity, -Infinity], [Infinity]]) { p.hi(xs); p.lo(xs); p.best(xs); p.range(xs) }
for (const a of [NaN, 1, 0, -0, 0.5]) for (const b of [NaN, 1, 0, -0]) { p.notLess(a, b); p.geq(a, b); p.clamp(a, b, 1); p.same(a) }
