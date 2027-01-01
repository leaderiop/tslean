import * as p from "./p087-number-text.ts"
for (const x of [0, -0, 1, -1, 1e20, 1e21, 123456789012345680000, 2 ** 53, 2 ** 53 - 1, -(2 ** 53 - 1), 1e15, NaN, Infinity, -Infinity, 0.5, 1e-7, 1.7976931348623157e308]) { for (const f of [p.t, p.s, p.c, p.len, p.back, p.neg, p.js, p.und, p.nul]) f(x) }
p.und(undefined); p.nul(null); p.join2([null, 1]); p.bigs(-0n); p.bigs(10n ** 30n)
