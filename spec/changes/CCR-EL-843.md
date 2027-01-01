---
date: 2027-01-01
task: T-P6-830
---

CCR-EL-843 — T-P6-830: a built-in that Node 22 does not have refuses the declaration that uses it, with the new code `TSL-E255`. `Math.f16round`, `RegExp.escape` and `Error.isError` of a text were accepted, and of the first we said that it throws nothing; in Node 22 each of these calls throws. The 40 entries of the list are what 22.12.0 and 22.22.0 lack and 26.13.0 has. No model changes.

## spec/components/008-tsl-diagnostics.md

CCR-EL-843 — T-P6-830: the row of `TSL-E255`.

## spec/components/006-jsnum-semantics.md

CCR-EL-843 — T-P6-830: the last digit of a power that is not exact differs between Node 22 and 26, where the model fails.
