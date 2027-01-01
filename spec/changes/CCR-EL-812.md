---
date: 2027-01-01
task: T-P6-793
---

CCR-EL-812 — T-P6-793: `packages/translate/src/operations.ts` found the operation of a service by the end of its model id (`/Context#Service.op`), so the closed list of core seams did not have it, and its guard did not see it. It is a seam now, and the guard sees an id by its parts too.

## spec/behaviors/007-p5-library-adapters.md

CCR-EL-812 — T-P6-793: the closed list of core seams of BEH-EL-025 gains `packages/translate/src/operations.ts`, which reads one model id of Effect, the operation of a service. A source reaches Effect also when it spells a part that only an Effect model id has.

## spec/invariants.md

CCR-EL-812 — T-P6-793: INV-EL-021 says the same of a part of an id, and its core seams gain `packages/translate/src/operations.ts`.

## spec/traceability.md

CCR-EL-812 — T-P6-793: the row of BEH-EL-025 names `packages/translate/src/operations.ts`, a core seam.
