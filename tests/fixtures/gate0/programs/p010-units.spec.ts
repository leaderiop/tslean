import * as p from "./p010-units.ts"
for (const s of ["", "a", "😀", "a😀b", "\ud83d", "\ude00", "\ude00\ud83d", "\ud83d\ud83d\ude00", "é", "e\u0301", "👨‍👩‍👧", "\uffff", "\0"]) { p.parts(s); p.units(s); p.points(s); p.rev(s); p.rev2(s); p.first(s); p.codes(s); p.cps(s); p.past(s); for (const n of [0, 1, 2, -1, 1.5, NaN]) p.cut(s, n) }
p.glue("\ud83d", "\ude00"); p.glue("\ude00", "\ud83d"); p.glue("a", "b")
