---
date: 2027-01-02
task: T-P6-868
---

CCR-EL-869 — T-P6-868, the module of an Effect schema that inputs are drawn from runs in a worker of its own (TSL-S2; EL-COMP-009 §8.3, §8.6, §8.7): no code of the program runs in the thread that compares and writes the report. Until now that module ran there. One that put another function in the place of `BigInt` turned a run with 12 divergences of 12 cases into `pass`, and one that called `process.exit(0)` ended the run with exit code 0 and no report. A schema that gives no answer makes the run fail at its declaration. The inputs of a seed are the same as before.

## spec/components/009-drt-encoding.md

CCR-EL-869 — T-P6-868: §8.3, the last open row of the table is closed; §8.6, what a schema without an answer does to the report; §8.7, where the value of a schema is made.
