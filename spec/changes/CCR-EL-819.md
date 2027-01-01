---
date: 2027-01-01
task: T-P6-803
---

CCR-EL-819 — T-P6-803: the guard of the core seams did not see a source that spells the name of the package `effect`. One such source hid a wrong rule (CCR-EL-813). The name is a criterion now, and the two sources that it finds are in the list.

## spec/behaviors/007-p5-library-adapters.md

CCR-EL-819 — T-P6-803: a source reaches Effect also when it spells the name of the package elsewhere than in an import. The closed list of BEH-EL-025 gains `packages/cli/src/assumption-families.ts` and `packages/front/src/types/brand.ts`, which recognises Effect's `Brand` without the adapter.

## spec/invariants.md

CCR-EL-819 — T-P6-803: INV-EL-021 says the same, and its core seams gain the two files.

## spec/traceability.md

CCR-EL-819 — T-P6-803: the row of BEH-EL-025 names the two files.
