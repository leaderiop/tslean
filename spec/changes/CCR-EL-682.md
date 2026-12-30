---
date: 2026-12-30
task: T-P6-682
---

CCR-EL-682 — T-P6-682 (TSL-S1; EL-COMP-008): a function, a class or a `const` that the program writes is refused with the new code `TSL-E253`, naming the place of the write. Under `// @ts-ignore`, `g = () => 2` after `function g(): number { return 1 }` left the readers of `g` with a theorem that says 1, `verify` printed PROVEN, and Node answers 2. The same held with no comment at all for `eval("g = () => 2")`. A local `const` that is written was translated to a program that Lean refuses. The rule reads the writes and not the diagnostic.

## spec/components/008-tsl-diagnostics.md

CCR-EL-682 — T-P6-682: the row of `TSL-E253`.
