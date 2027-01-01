---
date: 2027-01-01
task: T-P6-236
---

CCR-EL-817 — T-P6-236 (TSL-C3): one text has no limit of its own in the run of a module constant, and the constant has one budget, 80000 steps, where it had 500000 and another one for its texts, the reading of 10000 bytes. A text of more than 1200 bytes was refused as `TSL-E502` whatever read it. The budget is set by time, some 5 s of processor for the dearest constant, and a constant past it is refused with a text of its own: it is too dear to check, and nothing is said against its value. A text of more than 64 bytes is printed in pieces of 8, which the kernel reads in a third of the time. A concatenation of more than 32 parts counts the copies that its emitted term makes, and each level of a concatenation counts its own depth. No code is added.

## spec/components/008-tsl-diagnostics.md

CCR-EL-817 — T-P6-236: the row of `TSL-E502` has the one budget, its text and the sizes that reach it.
