import * as p from "./p080-closures.ts"
for (const xs of [[], [3, 1, 2], [-1, 0, 5], [NaN]]) { p.capt(xs); p.nested(xs); p.fold(xs); p.sumFilter(xs); p.find(xs, 1); p.everyE(xs) }
for (const n of [0, 1, 10, -1]) { p.rec(n); p.shadow(n) }
