import * as p from "./p001-neg-zero.ts"
for (const x of [-0, 0, -0.4, -0.5, 0.5, -0.9, 0.4, -1, NaN, 2.5, -2.5]) { p.rounded(x); p.shown(x); p.found(x); p.keyed(x); p.bits(x); for (const y of [-0, 0, 5, -5, 1, Infinity]) { p.product(x, y); p.sum(x, y); p.rem(x, y); p.pick(x, y) } }
for (const [a, b] of [[-5, 5], [-4, 2], [5, -5]] as const) p.rem(a, b)
for (const s of ["-0", "0", "-0.0", "", " -0 ", "-0x0", "-0abc", "-.0", "-1e-999"]) p.parsed(s)
