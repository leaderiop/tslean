import * as p from "./p111-wrapped.ts"
const ns = [{ v: 1 }, { v: 1, name: null }, { v: 1, name: "" }, { v: 2, name: " a ", l: [] }, { v: 1, l: [5], next: { v: 1, next: { v: 9 } } }, { v: 3, next: { v: 4 } }]
for (const n of ns) { for (const f of [p.deep, p.nm, p.nmK, p.len, p.low, p.chain, p.eq, p.depth, p.sum, p.truth]) f(n); for (const i of [0, 1, -1]) p.idx(n, i) }
p.sum(undefined)
for (const x of [0, -0, 1, -3, NaN]) { p.opsW(x, 2); p.opsW(2, x); p.callOpt(true, x); p.callOpt(false, x); p.fnList(x); p.fnArg(x); p.makeW(x, 1); p.curryW(x, 1, 2) }
