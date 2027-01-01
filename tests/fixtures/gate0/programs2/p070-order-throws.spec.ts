import * as p from "./p070-order-throws.ts"
for (const a of ["", "A"]) for (const b of ["", "B"]) { for (const f of [p.args, p.sum, p.obj, p.list, p.tmpl, p.and, p.cond, p.cmp, p.spread, p.method, p.viaSay, p.useDflt]) f(a, b); p.idx(a, [5, 6], b); p.idx(a, [], b); p.mapAll([a, b]) }
