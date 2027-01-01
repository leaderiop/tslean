---
date: 2027-01-01
task: T-P6-269
---

CCR-EL-811 — T-P6-269 (TSL-C3): with `noUncheckedIndexedAccess` off, an index read inside a literal or a conditional is the option of the element where its place is typed `T | undefined`, as it is at a returned value and an argument. It was refused `TSL-E246`. It still is where the checker narrows the place by its own type of the literal. The refusal `TSL-E118` of types that name each other across modules says what to do. No version of the TSIR changes.

## spec/components/008-tsl-diagnostics.md

CCR-EL-811 — T-P6-269: the row of `TSL-E246`: an element inside a literal or a conditional at a place typed `T | undefined`.
