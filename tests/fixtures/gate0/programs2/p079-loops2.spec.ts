import * as p from "./p079-loops2.ts"
for (const n of [0, 1, 2, 3, 4, 5, 7, -1, NaN]) { p.label(n); p.labelW(n); p.dw(n); p.condUpd(n) }
p.early([1, -1]); p.nest([[1, 0, 5], [2], []]); p.sw(["a", "skip", "q", "stop", "a"]); p.setLoop([1, 2, 1, 3]); for (const xs of [[], [1], [1, 2, 3, 4, 5, 6, 7]]) p.boundOnce(xs); for (const x of ["a", "b", "c"]) { p.swDefFirst(x); p.swBlock(x) }
