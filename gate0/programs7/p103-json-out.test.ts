import * as p from "./p103-json-out.ts"
for (const n of [0, -0, 1, NaN, Infinity, 2 ** 53, 1e21]) { p.num(n); p.opt(n); p.list(n); p.nest("a", n); p.date(n); p.big(n) }
p.opt(undefined); p.list(undefined); p.top(undefined)
for (const s of ["", "\"", "\\", "\n\u0001\u2028\x7f", "\ud83d", "\ude00\ud83d", "😀", "</script>", "é"]) { p.txt(s); p.top(s); p.nest(s, 1); p.ind(s); p.spread(s); p.spread2(s) }
for (const s of ["[1,2]", "null", "{}", "\"a\"", "1", "-0", "1e400", " 1 ", "01", "true", "\"\\ud83d\"", "{\"length\":3}", "1.0", "123456789012345678901"]) { try { p.parsed(s) } catch { } try { p.parsedK(s) } catch { } }
