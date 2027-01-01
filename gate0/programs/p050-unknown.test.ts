import * as p from "./p050-unknown.ts"
for (const x of [null, undefined, 0, -0, NaN, "", "a", true, [], [undefined], {}, { a: undefined }, { length: 2 }, { length: "x" }, new Date(0), 1.5]) { p.kind(x); p.keys(x); p.len(x); p.truthy(x); p.same(x, x); p.vals(x); for (const k of ["a", "toString", "length", "__proto__", "0", "constructor"]) { p.own(x, k); p.has(x, k) } }
