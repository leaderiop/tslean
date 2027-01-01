import * as p from "./p019-regex-state.ts"
for (const s of ["", "a", "aa", "ba", "one two", "1a22b", "a=b c= =d"]) { p.twice(s); p.sticky(s); p.local(s); p.localy(s); p.loop(s); p.all(s) }
p.inLoop(["a", "a", "a", "b", "ba"]); p.plain(["a", "a", "b"])
