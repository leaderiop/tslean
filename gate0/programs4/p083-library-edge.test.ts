import * as p from "./p083-library-edge.ts"
const N = [0, -0, 1, 2, 3, -1, -2, 5, 1.5, -0.5, NaN, Infinity, -Infinity]
const S = ["", "a", "aba", "😀b", "\ud83d", " a \ufeff", "$&", "ß", "İ", "ΑΣ", "ŉ"]
const ok = <T>(f: () => T): void => { try { f() } catch {} }
for (const s of S) { p.up(s); p.low(s); p.wf(s); p.trimS(s); ok(() => p.enc(s)); for (const n of N) { ok(() => p.rep(s, n)); if (n !== Infinity) { p.padS(s, n, ""); p.padS(s, n, "xy"); p.padE(s, n) } p.code(s, n); p.cp(s, n); p.ch(s, n); for (const m of N) { p.sub(s, n, m); p.sli(s, n, m) } for (const t of ["", "a", "b", "\ude00"]) { p.idx(s, t, n); p.starts(s, t, n); p.ends(s, t, n); p.spl(s, t, n) } } for (const t of ["", "a", "b"]) { p.last(s, t); p.inc(s, t); for (const r of ["", "$$", "$&$&", "$`", "$'", "$1", "$"]) { p.repl(s, t, r); p.replAll(s, t, r) } } }
for (const n of [...N, 65, 65536 + 65, 0xd83d, 0x1f600, 0x110000]) { p.from(n); ok(() => p.fromCp(n)); p.isInt(n); p.sign(n); p.rnd(n); ok(() => p.sq(n)); for (const m of N) { p.mm(n, m); p.imul(n, m) } }
const L = [[], [1], [1, 2, 3], [NaN, 1, -0]]
for (const xs of L) { p.fl(xs); for (const n of N) { p.aAt(xs, n); ok(() => p.aWith(xs, n)); p.aGet(xs, n); p.aInc(xs, n); for (const m of N) { p.aSlice(xs, n, m); p.aIdx(xs, n, m) } } }
p.jn([undefined, "a", undefined], ","); p.jn([], ","); p.jn([undefined], "")
for (const s of ["", " ", "12", " 12px", "-0", "+5", "0x1f", "1e3", ".5", "5.", "Infinity", "-Infinityx", "1_0", "\u00a07\ufeff", "0b11", "0o7", "1e1000", "--1", "9007199254740993", "١"]) { p.pInt(s); p.pFlo(s); p.num(s) }
