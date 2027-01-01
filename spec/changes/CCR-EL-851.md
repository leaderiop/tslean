---
date: 2027-01-01
task: T-P6-843
---

CCR-EL-851 — T-P6-843, the kind of a value (TSL-S2; EL-COMP-007 §6). `typeof o`, `Array.isArray(o)`, a truth test, `xs.flat()` and `xs.concat(ys)` were answered by the type of the value, and the theorem named no assumption: `kind(o) = "object"` was proven for every `o` of the type `{ readonly id: number }`, and Node gives `"function"` for `Object.assign(() => 0, { id: 1 })`, which TypeScript takes without a cast. Only a union of a primitive and a record had an entry. Now each such question has the located entry `a:realm.6.<name>.<n>`, and it is refused (`TSL-E305`) where an ordinary text, number, list or function has the type as it is: `object`, `{ readonly length: number }`. A list or a dictionary of a caller that becomes an `unknown` has the entry at that place. `typeof x === "number"` asks for numbers alone: it is refused only where a number has the type, relies on the entry only where a primitive that holds no field can have it, and in a union with `number` itself a number is that member. So a test such as `typeof x === "string"` on a union of a text and a record no longer has the entry of T-P6-108, for no excluded value answers it otherwise. §6 said that a truth test relies on nothing: `""` is a `{ readonly length: number }`, and it is false. A primitive has the type of a dictionary by way of a `{}`, so a truth test of a dictionary has the entry. "The program makes the value" is now a closed list (`made-by-program.ts`): a parameter or the variable of a `for…of` that is assigned again counted as made by the program, also for `Object.hasOwn` (T-P6-786), which was accepted for it and is refused now (`TSL-E305`). Differential testing hands in functions, lists and texts for records.

## spec/components/007-ownership-tier1.md

CCR-EL-851 — T-P6-843: §6, *The kind of a value*, and the truth test in *The record member of a union*; §10, what the sixth assumption also excludes.

## spec/components/008-tsl-diagnostics.md

CCR-EL-851 — T-P6-843: `TSL-E305`, a question about the kind of a value.

## spec/components/009-drt-encoding.md

CCR-EL-851 — T-P6-843: §8.7, the situation `other-kind`.

## spec/components/013-tsl-report.md

CCR-EL-851 — T-P6-843: §3, the entry at a question about the kind of a value.
