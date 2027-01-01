---
date: 2027-01-01
task: T-P6-821
---

CCR-EL-838 — T-P6-821, second part (TSL-S1; EL-COMP-008): `TSL-E015` also refuses an import with the name `eval` or `arguments`, and a write to what JavaScript cannot write to once the types are gone, such as `(eval as any) = 1` or, with the error of TypeScript silenced, `(o?.q as any)++` and `[([x])] = b`; further a comma behind the rest of a pattern, a `delete` of a variable or of a private field under an assertion; an `in` under an assertion in the first part of a `for`; `for (async of …)`; `arguments` in a field or a static block of a class; `("use strict" as T)` in a function with a default value among its parameters; and a comment that ends the line before a `++` or `--`, once the parentheses around the assertion are gone. Without any assertion: an `await` in the computed name of a method below es2018, or in what a class at the top of a module extends below es2017, an `await` or a `yield` in a class with a decorator or in a namespace, and `export default class` without a name for which the compiler uses a name that it never writes. A private name that stands alone (TS1451) is `TSL-E013` under a comment. Before, a function beside each of these was accepted, and Node loads nothing of the file.

## spec/components/008-tsl-diagnostics.md

CCR-EL-838 — T-P6-821: the row of `TSL-E015`, points 5, 7a to 7d, 7f to 7h.
