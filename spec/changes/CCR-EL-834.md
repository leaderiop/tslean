---
date: 2027-01-01
task: T-P6-821
---

CCR-EL-834 — T-P6-821 (TSL-S1; EL-COMP-008): syntax that TypeScript takes without an error and Node does not read refuses the project with the new code `TSL-E015`: a deferred import, and, for the target `esnext`, a decorator and an `accessor` field; also a binding `await` in a file that Node reads as an ES module, a class, an enum, a namespace or an `import … =` with the name `eval` or `arguments`, half a pair of units in the name of an export, a private name in a destructuring pattern, and a function or a class that is the whole body of an `if` or a loop, where TypeScript says nothing. What Node 22 does not read and Node 26 does is refused with the same code: `using` for the target `esnext`, `import.source(…)`, flags for a group and one name for two groups in a regular expression. Three errors that a comment can silence are `TSL-E013` now: TS1200, TS2523 and TS2524. A function beside `import defer * as m from "./m.ts"` was accepted, and Node loads nothing of the file.

## spec/components/008-tsl-diagnostics.md

CCR-EL-834 — T-P6-821: the row of `TSL-E015`.
