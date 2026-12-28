---
date: 2026-12-27
task: T-P6-303
---

CCR-EL-448 — T-P6-303 (soundness; TSL-S2; EL-COMP-013 revision 1.35 §3, EL-COMP-008 revision 1.136): a function that is given more arguments than its type shows was applied to those its type shows, so Lean proved that `[5, 5].map(g)` has two equal elements. A `const` keeps the parameters of its function, a rest list that a type hides is refused where the function is given more than the type shows, and what the program does not show is assumed to read no further argument.

## spec/components/008-tsl-diagnostics.md

CCR-EL-448 — T-P6-303 (soundness; EL-COMP-013 revision 1.34 §3) adds a trigger to `TSL-E214`, no new code: a function that takes a rest list stands at a type that does not show the list, and a place of the program gives a function of such a type more arguments than it shows (`apply((...a) => a.length)` with `apply(f: (a: number) => number)`, which hands `f` to `xs.map`). The model gives it what the type shows. `TSL-E512` narrows: a `const` whose type shows fewer parameters than its function takes (`const f: (a: number) => number = (a, i = 0) => a + i`) keeps those of the function.

## spec/components/013-tsl-report.md

CCR-EL-448 — T-P6-303 (soundness; TSL-S2; EL-COMP-008 revision 1.136): §3 *A function takes what its type shows*: a function whose body the program does not show and that is given more arguments than its type shows is assumed to read none of them; the entry of the library call says so, and a place where the type gains a parameter has an `a:function-input` entry of its own.
