import * as p from "./p100-iterators.ts"
for (const xs of [[], [1], [1, 2], [NaN, 3], [-0, 0]]) { p.twice(xs); p.next2(xs); p.forTwo(xs); p.joined(xs); p.each(xs); p.maxA(xs); p.grp(xs) }
p.twiceM(new Map([["a", 1]])); p.mapFrom([["a", 1]])
