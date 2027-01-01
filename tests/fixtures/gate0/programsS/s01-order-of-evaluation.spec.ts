import * as p from "./s01-order-of-evaluation.ts"
for (const n of [0, 1, 3, 4, 6, 11, -1, -0, NaN, 0.5, Infinity]) { p.compoundMinus(n); p.paramDefaults(n); p.returnInCondition(n) }
for (const b of [true, false]) p.ternaryOrder(b)
p.shortChain({}); p.shortChain({ f: { g: [4, 5, 6] } }); p.whileAssign([1, 0, 1, 1]); p.whileAssign([])
