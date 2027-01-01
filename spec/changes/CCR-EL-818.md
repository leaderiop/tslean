---
date: 2027-01-01
task: T-P6-806
---

CCR-EL-818 — T-P6-806 (TSL-S2): a schema constant is refused with TSL-E401 instead of being `typeOnly` where one release of Effect throws for a limit, a text or a range that it gives, or where the text that it gives may be another one than the type says. The limits of the checks of a length have to be finite and known. The argument of `String.snakeToCamel`, `capitalize`, `uncapitalize`, `toUpperCase`, `toLowerCase`, `trim` and of `Array.range` has to be known, and one for which TypeScript, Node and both releases agree. No key, node or kind of the TSIR is added, and no version.

## spec/components/011-effect-adapter.md

CCR-EL-818 — T-P6-806: §6, which lengths, texts and ranges a schema constant may give, and the script that compares two releases of Effect.
