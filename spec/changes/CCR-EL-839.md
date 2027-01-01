---
date: 2027-01-01
task: T-P6-821
---

CCR-EL-839 — T-P6-821, the wrong values (TSL-S1; EL-COMP-008): `TSL-E015` also refuses what the compiler turns into another program when it drops the parentheses around an assertion: a sign before the same sign (`-(-x as number)` is `--x`, and gives 4 for 5), a comment of several lines that stands first in the parentheses behind `return`, `yield` or `throw` (the function returns `undefined`), and a class at the start of a statement. Under `removeComments` a comment does not keep two signs apart, and for a target below es2017 the value of an `await` stands behind a `yield` too; the body of an arrow function without a block counts always, since the compiler writes a `return` for it as soon as the function needs a variable. Each was accepted, with the value that the source means, and Node gives another one. The code is now called "Syntax that Node does not read, or reads as another program".

## spec/components/008-tsl-diagnostics.md

CCR-EL-839 — T-P6-821: the row of `TSL-E015`, point 7a.
