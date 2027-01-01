import * as p from "./p075-strings-build.ts"
for (const s of ["", "a-b-c", "aab", "😀😀", "\ud83d\ud83d\ude00", "aba", "xyz!", "0123", " 1", "a\n\n b \n", "k=v&x&=&a=b=c", "-", "é"]) { for (const f of [p.camel, p.rle, p.pal, p.caesar, p.toNum, p.lines, p.query, p.uniq, p.un]) f(s); for (const c of ["a", "", "\ud83d", "😀"]) p.count(s, c); for (const i of [0, -1, 1, 99, -99]) p.at(s, i) }
for (const [a, b] of [["1.2", "1.10"], ["1", "1.0"], ["1.x", "1"], ["", "0"], ["1.2.3", "1.2"], ["0x10", "16"], ["1e1", "10"]] as const) p.cmpVer(a, b)
