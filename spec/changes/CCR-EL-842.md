---
date: 2027-01-01
task: T-P6-821
---

CCR-EL-842 — T-P6-821, a wrong value without an assertion (TSL-S1; EL-COMP-008): `TSL-E015` also refuses a comment on a line of its own where the compiler moves it behind a `return` or a `yield`, which then ends before its value: behind the `=>` of an arrow function without a block in which the compiler needs a variable, behind `await` below es2017, behind the `delete` of a `?.` below es2020, and before the name of a class with an `accessor`. `(z) =>`, a comment on the next line, then `x + (z?.q ?? 0)` was accepted and returns `undefined` when it is compiled for es2019.

## spec/components/008-tsl-diagnostics.md

CCR-EL-842 — T-P6-821: the row of `TSL-E015`, point 7a.
