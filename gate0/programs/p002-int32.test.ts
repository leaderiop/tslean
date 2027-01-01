import * as p from "./p002-int32.ts"
const X = [0, -0, 1, -1, 2147483647, 2147483648, 4294967295, 4294967296, -2147483648, -2147483649, 9007199254740991, 1e21, -1e21, 1.9, -1.9, NaN, Infinity, 6442450944.5, 2 ** 70]
for (const x of X) { p.or0(x); p.unsigned(x); p.flags(x); for (const n of [0, 1, 31, 32, 33, -1, 1.5, NaN, 2 ** 32]) { p.shl(x, n); p.shr(x, n); p.ushr(x, n); p.mix(x, n) } }
for (const s of ["", "hello", "ts-lean is long enough to overflow", "\ud800\udc00é"]) { p.hash(s); p.fnv(s) }
