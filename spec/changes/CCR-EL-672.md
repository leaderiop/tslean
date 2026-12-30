---
date: 2026-12-30
task: T-P6-672
---

CCR-EL-672 — T-P6-672 (TSL-S8; EL-COMP-005 §3): a library type with two arguments or more (`Effect<A, E>`, `Result<A, E>`) that repeats a part is written once in a TSIR document, and once in the Lean of a program, as a tuple and a function type are. It doubled with each level, in time and in text. From 16 nodes on it is an `alias` named `Library-<h>`, and an `abbrev` in `<Root>/Shapes.lean` where its Lean type is made of its arguments.

## spec/components/005-tsir-v0.md

CCR-EL-672 — T-P6-672 (TSL-S8): §3 names the library types among the types that are written once. No change of the format: `alias` was there, as for CCR-EL-438. A document without one reads as before.

## spec/components/008-tsl-diagnostics.md

CCR-EL-672 — T-P6-672 (TSL-S8): `TSL-E500` for a type over the size limit names a library type as the program does (`Effect<…>`), not `lib<…>`, and gives advice that fits it. What is refused stays the same.

## spec/components/013-tsl-report.md

CCR-EL-672 — T-P6-672 (TSL-S8): the text summary of `verify` gives the translator's reason for the first five declarations it refused, and a pass says how many declarations were refused. The report's format and the exit codes stay the same.
