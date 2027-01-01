import * as p from "./p068-finally-flow.ts"
for (const n of [0, 1, 2, 3, 5, -1, NaN]) { p.ret(n); p.thrown(n); p.inner(n); p.list(n); p.catchThrow(n); p.msg(n); p.cond(n); p.inExpr(n); p.order(n, -1); p.order(n, 2) }
for (const xs of [[1, 0, 2, -1, 3], [], [6, -1], [-1, 6], [NaN, 0]]) { p.inLoop(xs); p.some(xs) }
