import * as p from "./p003-power.ts"
const X = [0, -0, 1, -1, 2, -2, 0.5, -8, 3, NaN, Infinity, -Infinity, 53, 1023, 1024, -1074, 1 / 3]
for (const a of X) { p.square(a); p.neg(a); p.isEven(a); p.isOdd(a); for (const b of X) { p.pow(a, b); p.mpow(a, b); p.rem(a, b); p.div(a, b) } }
for (const [i, n] of [[-1, 3], [7, 3], [-3, 3], [1, 0], [-1, -3]] as const) p.wrap(i, n)
