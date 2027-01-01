import * as p from "./p102-optional-chains.ts"
const ns = [{ v: 1 }, { v: 1, name: null }, { v: 1, name: "" }, { v: 2, name: " a ", l: [] }, { v: 1, l: [5], next: { v: 1, next: { v: 9 } } }, { v: 3, next: { v: 4 } }]
for (const n of ns) { for (const f of [p.deep, p.deepD, p.nm, p.nmK, p.len, p.low, p.chainCall, p.eq, p.neq, p.depth, p.sum, p.truth]) f(n); p.idx(n, 0); p.idx(n, 1) }
p.sum(undefined); for (const x of [null, undefined, 0]) p.looseN(x); for (const s of [null, "", "x"]) { p.not(s); p.nnE(s) }
