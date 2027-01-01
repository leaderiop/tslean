import * as p from "./s08-dates.ts"
const T = [0, -1, 1, 1e12, 8.64e15, 8.64e15 + 1, -8.64e15, -62198755200000, 951782400000, 1.9, -1.9, -0, NaN, Infinity, -62167219200000]
for (const t of T) { p.sharedDate(t); p.copiedDate(t); p.invalidDate(t); p.dateParts(t); p.inList(t); for (const n of [0, 1, 12, -1, 1.5, NaN, 1e9, 13, 24, -25]) { p.setterGives(t, n); p.setHoursMany(t, n) } for (const u of T) p.dateMath(t, u) }
for (const y of [0, 1, 99, 100, 1900, 2000, 2024, 2023, -1, 275760, 275761, 99.9, -0, NaN]) { p.smallYear(y); for (const m of [0, 1, 2, 3, 11, 12, -1]) p.monthEnd(y, m) }
for (const s of ["", "2020-01-01", "2020-01-01T00:00", "2020-13-01", "2020-02-30", "2020-02-30T00:00:00Z", "+020200-01-01T00:00:00Z", "-000000-01-01T00:00:00Z", "2020-01-01T24:00:00Z", "2020-01-01T24:00:01Z", "2020", "2020-06", "2020-01-01T00:00:00.1234Z", "2020-01-01T00:00+05:30", "x"]) p.parsed(s)
