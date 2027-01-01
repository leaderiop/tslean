import * as p from "./p040-loops.ts"
for (const n of [0, 1, 3, 5, -1, 2.5, NaN]) { p.label(n); p.doCont(n); p.swNum(n); p.two(n); p.shadow(n) }
p.down(4); p.down(0); for (const x of ["a", "b", "c", "d"]) p.sw(x)
