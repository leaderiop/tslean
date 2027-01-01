import * as p from "./p012-search.ts"
for (const [s, t] of [["", ""], ["abc", ""], ["abcabc", "abc"], ["aaaa", "aa"], ["abc", "d"], ["", "a"], ["😀", "\ude00"]] as const) { p.io0(s, t); p.count(s, t); p.bare(s, t); for (const n of [0, 1, -1, 3, 6, 7, NaN, Infinity, -Infinity, 1.9]) { p.io(s, t, n); p.sw(s, t, n) } }
