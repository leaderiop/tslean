import * as p from "./p015-split.ts"
for (const s of ["", "a", "a,b", ",a,,b,", "a b  c ", " a", "😀b", "a;b,c", "k=v=w", "k", "=", "\n\t x"]) { p.ws(s); p.csv(s); p.keep(s); p.chars(s); p.words(s); p.kv(s); for (const sep of ["", ",", " ", "ab"]) { p.sp(s, sep); p.there(s, sep); for (const n of [0, 1, 2, -1, 1.9, 4294967296, 4294967297, NaN]) p.spl(s, sep, n) } }
