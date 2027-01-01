import * as p from "./s07-iterators.ts"
for (const n of [0, 1, 2, 3, 5, 9, -1, 0.5]) { p.lazy(n); p.helpers(n); p.dropped(n); p.sent(n) }
for (const s of ["", "1a2", "x", "12b"]) p.matchIterator(s)
