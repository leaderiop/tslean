import * as p from "./p101-error-classes.ts"
for (const k of ["", "x", "deep", "r", "t", "n", "u", "o", "ok"]) for (const f of [p.by, p.msg, p.nm, p.re, p.fin, p.ty, p.nul]) f(k)
for (const s of ["", "{", "1", "[1,]", "nul"]) { p.jsonErr(s); p.jsonMsg(s) } p.reduceErr([]); p.reduceErr([1, 2])
