import * as p from "./p013-order.ts"
const S = ["", "a", "B", "b", "10", "9", "😀", "\uffff", "\ud83d", "é", "e\u0301", "aa", "Z"]
for (const a of S) for (const b of S) { p.lt(a, b); p.cmp(a, b); p.loc(a, b) }
p.sorted(S); p.sorted2(S); p.max(S); p.nums([10, 9, 1, -1, -2, 1e21, 0.5, NaN])
