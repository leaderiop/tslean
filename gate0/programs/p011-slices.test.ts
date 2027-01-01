import * as p from "./p011-slices.ts"
const N = [0, 1, -1, 2.9, -2.9, NaN, Infinity, -Infinity, 10, -0, -0.5]
for (const s of ["", "abcde", "😀"]) for (const a of N) { p.sl1(s, a); p.at(s, a); for (const b of N) p.sl(s, a, b) }
for (const f of ["", "a", "a.b", "a.tar.gz", ".", ".x", "x."]) { p.last(f); p.ext(f); p.stem(f); p.after(f, "."); p.before(f, "."); p.after(f, ""); p.before(f, "zz"); p.after(f, "zz") }
