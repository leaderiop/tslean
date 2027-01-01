import * as p from "./p036-sort.ts"
const rs = [{ k: 1, id: "a" }, { k: 0, id: "b" }, { k: 1, id: "c" }, { k: 0, id: "d" }, { k: NaN, id: "e" }, { k: -0, id: "f" }]
p.stable(rs); p.desc(rs); p.stable(rs.slice(0, 4))
for (const xs of [[3, 1, 2], [2, 1], [5, 4, 3, 2, 1], [NaN, 2, 1], [3, NaN, 1, 2], [1, 2, 3, 3, 2, 1, 0, 9, 8, 7, 6, 5, 4, 11, 10, 20, 19, 18, 17, 16, 15, 14, 13, 12]]) { p.byBool(xs); p.byNeg(xs); p.nan(xs) }
p.undef([1, undefined, 3, undefined, 2]); p.undef([undefined, 1]); p.dflt(["undefined", undefined, "v", "a"]); p.dedupe(["b", "a", "b"]); p.bools([true, false, true])
