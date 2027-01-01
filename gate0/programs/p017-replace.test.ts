import * as p from "./p017-replace.ts"
const R = ["$&", "$1", "$2", "$$", "$10", "$01", "$0", "$", "$`", "$'", "[$&$&]", "$<y>", "$<z>", "$<y", "$3", "$$1"]
for (const r of R) { for (const s of ["", "aaxb", "bax", "ccc"]) { p.first(s, "a", r); p.every(s, "a", r); p.rx(s, r); p.first(s, "", r); p.every(s, "", r) } p.named("on 2020-10!", r) }
for (const s of ["", "ab cd ef", "bcc abc", "axxb", "😀", "<a href=\"x&y\">", "  a \n b "]) { p.swap(s); p.fn(s); p.empty(s); p.esc(s); p.squeeze(s) }
