import * as p from "./p104-tuples-rest.ts"
p.swap([1, "a"]); p.last([1]); p.last([1, 2, 3]); p.opt([1]); p.opt([1, "b"]); p.dfl(1); p.dfl(1, undefined, 2); p.spreadArgs([1, 2])
for (const xs of [[], [1], [1, 2, 3]]) { p.callRest(xs); p.tail(xs); p.headTail(xs); p.concatL(xs, xs) }
