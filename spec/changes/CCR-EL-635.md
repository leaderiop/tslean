---
date: 2026-12-29
task: T-P6-635
---

CCR-EL-635 — T-P6-635 (EL-COMP-013, BEH-EL-012): a theorem is PROVEN only when no step of its run that failed or did not run says anything about it.

## spec/components/013-tsl-report.md

CCR-EL-635 — T-P6-635: with a failed audit, `verify` printed `P.t: PROVEN` for a theorem about another function than the one in the source. A step that failed or did not run now takes PROVEN and CONDITIONAL from every theorem, unless each of its failures belongs to a name: an axiom or a `sorry` of the proof library, or an annotation that was not read. New optional keys, which a run without a failure does not have: `only` of a step, `reason` and `unread` of a theorem, `reasons` of the digest. The verdict and the exit code stay as they were.

## spec/behaviors/003-claim-levels.md

CCR-EL-635 — T-P6-635: BEH-EL-012 has the third reason of UNPROVEN, "nothing is established: …".
