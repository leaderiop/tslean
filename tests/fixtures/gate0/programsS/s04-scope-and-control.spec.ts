import * as p from "./s04-scope-and-control.ts"
for (const n of [0, -0, 1, 2, 3, 4, 6, 11, 20, -1, -5, NaN, 0.5]) { p.switchFall(n); p.switchDefaultMiddle(n); p.switchNaN(n); p.switchTrue(n); p.finallyWins(n); p.loopValue(n); p.shadowed(n); p.recursionOfConst(n); p.paramChanged(n); p.emptyBodies(n) }
for (const b of [true, false]) p.varOutside(b)
p.switchInLoop([0, 1, 2, 0, -0]); p.switchInLoop([])
