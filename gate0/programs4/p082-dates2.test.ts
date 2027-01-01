import * as p from "./p082-dates2.ts"
for (const t of [0, -1, -86400001, 951782400000, 4107542400000, 8640000000000000, 8640000000000001, -8640000000000000, 1.5, -0.5, -0, NaN, Infinity, 1709164800000, -62167219200001]) { for (const f of [p.day, p.month, p.year, p.hours, p.local, p.valid, p.cut, p.addDay, p.zone]) f(t); p.same(new Date(t)) }
for (const [y, m, d] of [[2024, 1, 30], [99, 0, 1], [0, 0, 1], [2024, 12, 0], [2024, -1, 1], [1e6, 0, 1], [NaN, 0, 1], [2024.9, 1.9, 1.9]] as const) { p.parts(y, m, d); p.ctor(y, m, d) }
for (const s of ["2024-02-30", "2024-01-01", "2024-01-01T00:00:00", "x", "", "0"]) { p.parse(s); p.ofText(s) }
