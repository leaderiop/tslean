import * as p from "./p030-predicate-of-type.ts"
const withA = Object.assign([1, 2], { a: 9 })
for (const v of ["", "a", 0, -0, NaN, 1, true, false, null, undefined, [], [1], { a: 0 }, { a: 5, length: 3 }, withA]) { p.kind(v); p.nullish(v); p.truthy(v); p.list(v); p.size(v); p.size2(v) }
for (const v of ["", "0", 0, -0, NaN, 1]) p.not(v)
for (const a of ["", "x"]) for (const b of [0, NaN, 2]) { p.and(a, b); p.or(a, b) }
