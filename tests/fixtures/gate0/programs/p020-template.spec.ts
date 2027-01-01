import * as p from "./p020-template.ts"
p.t(undefined); p.t(null); p.t("x"); p.b(true); p.b(false); p.n(undefined); p.n(-0); p.n(0.5)
p.list([1, undefined, null, 2]); p.list([]); p.list([null]); p.nested([[1, 2], [], [3]]); for (const x of ["a", 1, -0, true, null, undefined, NaN]) p.str(x)
p.add("1", 2); p.add(1, 2); p.order(1, 2, "x"); p.order(-0, 0, "")
