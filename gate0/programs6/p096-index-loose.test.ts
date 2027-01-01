import * as p from "./p096-index-loose.ts"
for (const xs of [[], [0], [1, 2]]) { p.first(xs); p.isU(xs, 0); p.isU(xs, -1); p.isU(xs, 0.5); p.destr(xs); p.dflt(xs); p.sum(xs); p.add(xs); p.wrap(xs); p.list2(xs); p.pass(xs) }
for (const s of ["", "a", "b", "k=v"]) { p.str(s); p.strEq(s); p.matchG(s); p.split(s) }
for (const k of ["a", "q", "toString"]) { p.dict({ a: 1 }, k); p.mapRec({ a: { n: 1 } }, k) }
p.rec([]); p.recTyp([]); p.tern([]); p.tern([""]); p.lastOne([]); p.dictNn({}); p.dictNn({ a: 0 })
