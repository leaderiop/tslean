import * as p from "./p037-map-set.ts"
p.order([["b", 1], ["a", 2], ["b", 3]]); p.order([]); for (const s of ["", "aab", "😀😀", "\ud83d\ude00\ud83d"]) { p.chars(s); p.counts(s) }
p.uniq([NaN, NaN, 0, -0, 1, 1]); p.uniq([-0]); p.inter([1, 2, 3], [3, 2, 9, 8]); p.inter([1], [3, 2, 1]); p.group(["ab", "b", "ac", ""]); p.each(new Map([["b", 1], ["a", 2]]))
