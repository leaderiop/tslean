import * as p from "./p035-list-methods.ts"
const N = [0, 1, -1, 5, -5, NaN, Infinity, -Infinity]
for (const xs of [[], [1], [3, 1, 2, 1], [NaN, 0, -0]]) { p.un(xs); p.popShift(xs); p.fm(xs); p.rev(xs); p.red(xs); p.every(xs); p.past(xs); for (const a of N) { p.sp1(xs, a); p.at(xs, a); p.io(xs, a); p.wi(xs, a); for (const b of N) { p.sp(xs, a, b); p.sl(xs, a, b); p.fill(xs, a, b) } } for (const n of [0, 1, 5]) p.trunc(xs, n) }
p.cat([1], [[2, 3], []]); p.flat([1, [2, 3], []]); p.redr(["a", "b"]); p.made(0); p.made(3); p.of(3); p.from(0); p.from(3); p.from(-1); p.ks(["a", "b"])
