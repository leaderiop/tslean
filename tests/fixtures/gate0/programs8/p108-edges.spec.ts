import * as p from "./p108-edges.ts"
const long = (n: number, m: number): readonly number[] => Array.from({ length: n }, (_, i) => (i * 7919 + 13) % m)
for (const xs of [[], [1], [2, 1], [3, 1, 2], [1, 1, 0], [-0, 0, -1], [NaN, 2, 1], long(33, 17), long(70, 97), long(70, 3), long(130, 1009), [...long(40, 50)].sort((a, b) => a - b), [...long(64, 90)].sort((a, b) => b - a)]) { for (const f of [p.sNaN, p.sHalf, p.sInf, p.sNeg0, p.sCycle, p.mapNum, p.walk, p.walkI, p.walkPop]) f(xs); for (const d of [0, -0, 1, NaN]) p.setOrder(xs, d); p.sRec(xs.map((k, i) => ({ k: k % 3, t: `${i}` }))); p.sText(xs.map((x) => String.fromCharCode(x * 400))) }
for (const ks of [[], ["a"], ["a", "b", "a"], ["1", "0", "z"]]) for (const d of ["a", "z", "0"]) p.mapOrder(ks, d)
const N = [0, -0, 1, -1, 2, 3, -3, 5, -5, 7, 1e308, 5e-324, -5e-324, 0.5, 2 ** 53, 2 ** 53 - 1, -(2 ** 53), NaN, Infinity, -Infinity, 1e21]
for (const a of N) { p.finRet(a); p.negz(a); p.rnd(a); p.sumBig(a); p.useD(a, undefined); p.clos(a); for (const b of N) { p.rem(a, b); p.divs(a, b); p.mulBig(a, b); p.useD(a, b) } }
const S = ["", "a", "Z", "0x1F", "-0x1f", "12abc", " \u2003 7", "-", "+1", "zz", "1e3", "0b1", "99999999999999999999", "\u{1F600}", "\ud83d", "\ue000", "é", "e\u0301", "-0", "00012"]
for (const a of S) { p.radix(a); p.code(a); for (const b of S) p.cmpT(a, b) }
p.lab([[4, 2, 1, 5], [0, 9], [2, 3, 7], [8]]); p.lab([[1], [], [2]])
