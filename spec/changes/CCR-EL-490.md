---
date: 2026-12-28
task: T-P6-463
---

CCR-EL-490 — T-P6-463 (O7; EL-COMP-010 revision 1.14 §7): the solver's model is read with the names it gives to shared parts, so a counterexample with two equal longer texts or a deep record is replayed; what cannot be read is no longer called an encoder bug.

## spec/components/010-smt-analyzer.md

CCR-EL-490 — T-P6-463 (O7): §7 *Decoding*: the names that Z3 gives to parts of a value it uses twice (`let`) are read, in a value of every sort and at every place; before, such a counterexample was lost and called an encoder bug. A value in a form that nothing reads, or too long when written out, is `not replayed`, and no encoder bug.
