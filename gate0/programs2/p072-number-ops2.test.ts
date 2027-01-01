import * as p from "./p072-number-ops2.ts"
const X = [0, -0, 1, -1, 9007199254740991, -9007199254740991, 9007199254740992, 4503599627370496, 94906267, NaN, Infinity, -Infinity, 0.5, 1e308, 5e-324, 3]
for (const a of X) { p.inc(a); p.cut(a); p.digitSum(a); p.absMin(a); p.half(a); p.inf(a); p.neg(a); for (const b of X) { p.add(a, b); p.mul(a, b); p.sub(a, b); p.cmp(a, b); p.rem(a, b); p.avg(a, b) } }
