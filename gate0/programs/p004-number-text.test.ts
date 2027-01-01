import * as p from "./p004-number-text.ts"
for (const x of [0, -0, 1e20, 1e21, 1.5e21, 123456789012345680000, 1e-6, 1e-7, 1.25e-7, 0.1, 1 / 3, 5e-324, 1.7976931348623157e308, NaN, Infinity, -Infinity, 9007199254740993, 2 ** 64, 100, -1.5, 4.35, 1e16, 12345678901234567]) { p.text(x); p.plus(x); p.plus2(x); p.key(x); p.json(x); p.len(x); p.digits(x) }
