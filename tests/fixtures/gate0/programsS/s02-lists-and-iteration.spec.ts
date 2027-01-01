import * as p from "./s02-lists-and-iteration.ts"
const N = [0, 1, 2, 3, 4, 5, -1, -2, -5, 1.9, -1.9, -0, NaN, Infinity, -Infinity, 2 ** 32, 2 ** 31, -(2 ** 31)]
const L = [[], [1], [-0], [0], [NaN], [3, 1, 2], [10, 9, 1, -1, -2], [1, NaN, 0, NaN, 2], [-0, 0, -0], [1e21, 1e-7, 5, 50], [Infinity, -Infinity, NaN], [1, 2, 1, 2, 1], [0.5, 0.25, 1]]
for (const xs of L) { p.thirdArgument(xs); p.reduceRight(xs); p.sortNaN(xs); p.sortDefault(xs); p.sortBooleans(xs); p.entriesOf(xs); p.nestedBreak(xs); p.findLastOf(xs); try { p.reduceEmpty(xs) } catch {} for (const n of N) { p.includesNaN(xs, n); p.fromEnd(xs, n) } }
for (const n of N) { p.splicedOne(n); p.withAt(n); p.flatDeep(n); p.lengthCut(n); for (const m of N) { p.spliced(n, m); p.filled(n, m); p.copied(n, m, 5); p.copied(0, n, m) } }
for (const s of ["", "a", "ab", "\u{1f600}x", "\ud83d", "x\ude00y", "e\u0301"]) { p.letterOfText(s); p.restOfText(s) }
p.sortedText(["b", "a", "B", "é", "\u{1f600}", "\uffff", "", "aa", "a"]); p.sortedText(["10", "9", "-1"])
