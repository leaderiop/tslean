import * as p from "./p107-shared-lean-types.ts"
for (const d of [{}, { a: 1 }, { b: 1, 2: 2, 1: 0 }]) { p.dictGet(d); p.forIn(d) }
for (const x of [null, undefined, 0, 1]) p.bothNU(x)
for (const s of ["", "ab", "😀"]) p.keysTextP(s)
for (const t of [0, NaN, 1.5]) { p.strDate(t); p.dateNum(new Date(t)); p.dateCmp(new Date(t)) }
