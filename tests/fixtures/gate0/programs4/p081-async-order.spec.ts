import * as p from "./p081-async-order.ts"
for (const n of [0, 1, 3, -1]) { void p.seq(n); void p.loop(n); void p.leftFirst(n); void p.sumTwo(n, 2); void p.plain(n) }
for (const s of ["", "a"]) { void p.caught(s); void p.notAwaited(s); p.retNoAwait(s).catch(() => 0); void p.retAwait(s) }
