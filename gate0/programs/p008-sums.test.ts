import * as p from "./p008-sums.ts"
for (const xs of [[], [0.1, 0.2, 0.3], [1e16, 1, -1e16], [1, 2, 3], [NaN], [-0], [-0, -0], [9007199254740991, 1, 1]]) { p.total(xs); p.total2(xs); p.mean(xs) }
for (const x of [0, 1, 0.5, 9007199254740992, -0.1, NaN, -1, -0]) { p.countdown(x); p.inc(x); p.post(x) }
