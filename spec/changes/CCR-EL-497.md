---
date: 2026-12-28
task: T-P6-292
---

CCR-EL-497 — T-P6-292 (ADR-EL-014, D-06 A1; EL-COMP-009 revision 1.47 §8.5): a thread that V8 does not stop no longer keeps the process of the DRT gate or of `analyze` alive, and what was not run beside it is named and counted as a failure of the run.

## spec/components/009-drt-encoding.md

CCR-EL-497 — T-P6-292 (ADR-EL-014, D-06 A1): §8.5 *A thread that does not stop* (new): V8 does not stop every loop; no other thread of such a module is started beside it, what is not run any more is `harness` with the call to blame, and the process ends all the same.
