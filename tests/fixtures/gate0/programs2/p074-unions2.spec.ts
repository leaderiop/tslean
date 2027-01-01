import * as p from "./p074-unions2.ts"
for (const x of ["", "0", 0, -0, NaN, 1, undefined]) p.falsy(x)
for (const x of [0, -0, NaN, 1, undefined]) { p.or0(x); p.nn0(x) }
p.area({ kind: "box", w: 2 }); p.upd({ kind: "box", w: 2, h: 1 }); p.opt(undefined); p.opt({ ok: false, e: "" })
