import * as p from "./p014-case.ts"
for (const s of ["", "ABC", "ß", "İ", "ΑΣ", "ΑΣΑ", "Σ", "ǅ", "ŉ", "ﬁ", "𐐀", "É", "K", "helloWorld", "\ud800A", "I", "ẞ", "ΟΔΥΣΣΕΥΣ. Σ"]) { p.lower(s); p.upper(s); p.same(s, s.toUpperCase()); p.title(s); p.kebab(s); p.len(s) }
