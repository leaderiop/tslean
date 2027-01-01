---
date: 2027-01-01
task: T-P6-502
---

CCR-EL-827 — T-P6-502: the library builds on the pinned Lean 4.34.0 and on the candidate 4.38.0-rc2 from one source, and the canary builds its tests too. No pin, statement or axiom changes.

## spec/process/definitions-of-done.md

CCR-EL-827 — T-P6-502: the Lean canary builds `TsLean.Tests` too, and fails for each module that does not build, but for a failure that is written down with its task.
