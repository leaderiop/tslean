---
date: 2027-01-01
task: T-P6-236
---

CCR-EL-817 — T-P6-236 (TSL-C3): one text has no limit of its own in the run of a module constant, and the constant has one budget, 80000 steps, where it had 500000 and another one for its texts, the reading of 10000 bytes. A text of more than 1200 bytes was refused as `TSL-E502` whatever read it. The budget is set by time, some 5 s of processor in Lean for the dearest constant (up to 9 with the time of the system on a loaded machine), and a constant past it is refused with a text of its own: it is too dear to check, and nothing is said against its value. A text of more than 64 bytes that the run of a constant reads is printed in pieces of 8, which the kernel reads in a third of the time; any other long text stays in pieces of 64, which Lean elaborates at any length. Some small tables that were accepted are too dear now and are refused, each measured at 3 to 8 s of processor at the new limit: `toSorted` with a function over more than 27 numbers (60 before). So were a `new Set` of more than 123 texts, until CCR-EL-830, and a `Map` of more than 125 number keys, until CCR-EL-831. A concatenation of more than 32 parts counts the copies that its emitted term makes, and each level of a concatenation counts its own depth. No code is added.

## spec/components/008-tsl-diagnostics.md

CCR-EL-817 — T-P6-236: the row of `TSL-E502` has the one budget, its text and the sizes that reach it.
