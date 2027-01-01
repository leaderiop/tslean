import * as p from "./s06-classes-and-getters.ts"
for (const n of [0, -0, 1, 3, -2, 0.5, NaN]) { p.shapes(n); p.toTextInTemplate(n); for (const m of [0, 1, NaN]) p.valueInCompare(n, m) }
p.stacked([]); p.stacked([3, 1, 2])
