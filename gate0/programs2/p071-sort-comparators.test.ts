import * as p from "./p071-sort-comparators.ts"
const long = Array.from({ length: 40 }, (_, i) => (i * 7919) % 41)
for (const xs of [[], [1], [1, 2], [2, 1], [3, 1, 2], [1, 2, 3, 4, 5, 6, 7], [10, 9, 1, -1, 2, 100, 20, -0, 0], long, [NaN, 1, 0], [1e21, 5, 1000000]]) for (const f of [p.desc, p.one, p.minus, p.zero, p.bool, p.mod, p.weird, p.keep, p.dfltN]) f(xs)
p.text(["bb", "a", "ccc", "ab", ""]); p.undef([undefined, 1, undefined, -1]); p.dfltU(["z", undefined, "undefined", "a", undefined]); p.dfltB([true, false])
