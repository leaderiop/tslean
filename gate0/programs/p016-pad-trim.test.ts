import * as p from "./p016-pad-trim.ts"
for (const s of ["", "ab", "abcdef"]) for (const n of [0, 5, -1, 4.9, NaN, 3]) { for (const f of ["", " ", "xyz", "😀"]) p.pad(s, n, f); p.rep(s, n) }
for (const n of [0, 7, 42, 100, -5, 1.5]) p.two(n)
for (const c of ["\ufeff", "\u180e", "\u200b", "\u0085", "\u00a0", "\u2028", "\u3000", "\u000b", "\u001c", "\u1680", "\u202f", "\u2060"]) { p.trim(`${c}a${c}`); p.blank(c) }
p.table([["a", 1], ["longer name", 12345]])
