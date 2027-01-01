import * as p from "./z01-local-time.ts"
// the changes of New York and Lord Howe in 2024, and far and early times
const T = [0, 1710054000000, 1710053999999, 1710057600000, 1730613600000, 1730610000000, 1730617200000, 1712415600000, 1712413800000, 1728142200000, 1728140400000, -5000000000000, 4102444800000, 8640000000000000, -8640000000000000, NaN, 951782400000]
for (const t of T) { for (const f of [p.hour, p.minute, p.day, p.wday, p.month, p.year, p.offset, p.midnight, p.nextDay, p.ofsInt, p.dayLen, p.utcSame, p.back]) f(t); for (const h of [0, 1, 2, 3, 24, -1, 1.5, NaN]) { p.setH(t, h); p.setMin(t, h * 15); p.setM(t, h) } p.setY(t, 2023) }
for (const s of ["2024-03-10T02:30:00", "2024-11-03T01:30:00", "2024-04-07T01:45:00", "2024-10-06T02:15:00", "2024-01-01", "2024-01-01T00:00:00", "1883-11-18T12:00:00", "2024-03-10T02:30:00-05:00"]) { p.parseL(s); p.ofText(s) }
