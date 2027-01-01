import * as p from "./p069-local-lists.ts"
for (const xs of [[], [1], [3, 1, 2], [NaN, -0, 0], [2, 2]]) { p.evens(xs); p.popAll(xs); p.shiftAll(xs); p.unshift(xs); p.rev(xs); p.srt(xs); p.lenRet(xs); p.sw(xs); p.inc(xs); for (const i of [0, 1, 2, 3, 5, -1, 0.5, NaN]) p.idx(xs, i, 7); for (const n of [0, 1, 2, 5]) p.cut(xs, n) }
p.mset(["b", "a", "b"]); p.mset(["2", "1"]); p.mdel(["a", "b"], "a"); p.mdel([], "q")
