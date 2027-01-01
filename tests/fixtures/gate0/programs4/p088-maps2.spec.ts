import * as p from "./p088-maps2.ts"
for (const xs of [[], [0, -0], [-0, 0], [-0], [NaN, NaN], [1, 2, 1], [3, 1, 2]]) { p.numKeys(xs); p.hasNaN(xs); p.zero(xs); p.groupN(xs); p.clr(xs); for (const x of [0, -0, NaN, 1]) p.del(xs, x) }
p.fromPairs([["a", 1], ["b", 2], ["a", 3]]); p.getU(new Map([["a", undefined]]), "a"); for (const k of ["a", "b", "c"]) { p.upd(k); p.copy(new Map([["a", 1]]), k) }
