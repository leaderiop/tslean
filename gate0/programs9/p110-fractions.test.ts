import * as p from "./p110-fractions.ts"
const F = [0.5, -0.5, 0.1, 5e-324, -5e-324, 1.7976931348623157e308, 2 ** 53, 2 ** 53 - 1, 2 ** 52 + 0.5, 1 / 3, 0, -0, 1, -1, NaN, Infinity, -Infinity, 1.0000000000000002, 0.9999999999999999, 1e21, 1e-320, 3, 7, 2 ** 53 - 2]
const one = [p.isInt, p.eqInt, p.inf, p.zero, p.absNeg, p.absNegI, p.powB, p.truthy, p.inList, p.sw, p.setN, p.mapN, p.half, p.modF, p.mx, p.divF, p.keep, p.inRec, p.neg, p.abs]
for (const a of F) { for (const f of one) f(a); for (const b of F) { p.q(a, b); p.inMixed(a, b); p.qInt(a, b); p.qZero(a, b); p.twoQ(a, b); p.flo(a, b); p.tru(a, b); p.cei(a, b) } }
