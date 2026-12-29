---
date: 2026-12-29
task: T-P6-635
---

CCR-EL-635 — T-P6-635 (EL-COMP-013, BEH-EL-012): a theorem is PROVEN only when no step of its run that failed or did not run says anything about it.

## spec/components/013-tsl-report.md

CCR-EL-635 — T-P6-635: with a failed audit, `verify` printed `P.t: PROVEN` for a theorem about another function than the one in the source. A step that failed or did not run now takes PROVEN and CONDITIONAL from every theorem, unless each of its failures belongs to a name: an axiom or a `sorry` of the proof library, or an annotation that was not read. New optional keys, which a run without a failure does not have: `only` of a step, `reason` and `unread` of a theorem, `reasons` of the digest. The verdict and the exit code stay as they were. A theorem about a function whose name is a word of Lean (`end`, `from`) had an empty `about`, and with it no assumption and no boundary: it was `PROVEN` without the word that Node was never asked, or refutes it. A name of the program that belongs to no declaration now takes the level (`unknown` of a theorem).

## spec/components/004-source-maps.md

CCR-EL-635 — T-P6-635: a source map has the optional key `made`, the types that the translator makes itself. Without it a right theorem about a function that holds a value at such a type lost PROVEN, since no declaration has the name. No committed map changes.

## spec/behaviors/003-claim-levels.md

CCR-EL-635 — T-P6-635: BEH-EL-012 has the third reason of UNPROVEN, "nothing is established: …".
