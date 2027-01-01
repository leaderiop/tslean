import * as p from "./p062-destructure.ts"
for (const s of ["", "a", "ab", "😀b", "a😀", "\ud83d\ude00", "\ude00a"]) { p.two(s); p.idx(s); p.dflt(s) }
p.list([undefined, undefined]); p.list([]); p.skip(["a", "b", "c"]); p.nest({ a: {} }); p.nest({ a: { b: undefined } }); p.rename({ a: "q" })
