import * as p from "./p034-iteration-mutation.ts"
for (const xs of [[], [2, 2, 3], [1, 2, 4, 5], [2, 2, 2, 2]]) { p.idx(xs); p.back(xs) }
for (const n of [0, 1, 4, -1]) p.queue(n)
