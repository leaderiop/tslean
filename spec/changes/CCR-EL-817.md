---
date: 2027-01-01
task: T-P6-236
---

CCR-EL-817 — T-P6-236 (TSL-C3): one text has no limit of its own in the run of a module constant. A text of more than 1200 bytes was refused as `TSL-E502` whatever read it; the budget of all texts of a run, the reading of 10000 bytes, is now the only bound. A concatenation of more than 32 parts counts the copies that its emitted term makes, and each level of a concatenation counts its own depth. No code is added.

## spec/components/008-tsl-diagnostics.md

CCR-EL-817 — T-P6-236: the row of `TSL-E502` has the one bound over texts.
