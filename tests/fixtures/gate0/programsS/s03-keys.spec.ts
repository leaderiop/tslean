import * as p from "./s03-keys.ts"
const N = [0, -0, 1, -1, 1.5, NaN, Infinity, 1e21, 1e-7, 123456789012345680000, 4294967295, 0.1]
for (const a of N) { p.numberKey(a); p.readByText(a); p.setZero(a); p.mapNaN(a); p.inList(a); for (const b of N) p.sameKey(a, b) }
for (const ks of [[], ["b", "a", "b"], ["10", "9", "a", "01", "-1", "1.5"], ["4294967295", "4294967294", "x"], ["toString", "constructor", "valueOf"], ["", " ", "0"]]) p.orderOfKeys(ks)
for (const k of ["a", "__proto__", "toString", "1", "z"]) p.protoKey(k)
for (const xs of [[], [1, 2, 3], [-1, 5, -0], [3, 2, 1, 0], [NaN]]) { p.groupedByNumber(xs); p.groupedByText(xs); for (const ys of [[], [3, 2], [-0, NaN], [1, 2, 3, 4]]) p.setAlgebra(xs, ys) }
