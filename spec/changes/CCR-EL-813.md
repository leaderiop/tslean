---
date: 2027-01-01
task: T-P6-803
---

CCR-EL-813 — T-P6-803: every type that the package `effect` declares counted as known, so a type predicate in one that the adapter does not model was named by no assumption.

## spec/components/013-tsl-report.md

CCR-EL-813 — T-P6-803: of Effect, only `Effect`, `Layer`, `Option`, `Result` and the fields of a data class are known; every other type of the package is looked into like one of any package.

## spec/behaviors/007-p5-library-adapters.md

CCR-EL-813 — T-P6-803: the closed list of core seams of BEH-EL-025 gains `packages/front/src/predicate-uses.ts`, which asks the adapter which types of Effect it models. It compared the package name itself before.

## spec/invariants.md

CCR-EL-813 — T-P6-803: the core seams of INV-EL-021 gain `packages/front/src/predicate-uses.ts`.

## spec/traceability.md

CCR-EL-813 — T-P6-803: the row of BEH-EL-025 names `packages/front/src/predicate-uses.ts`, a core seam.
