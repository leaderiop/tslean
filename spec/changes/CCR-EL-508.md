---
date: 2026-12-28
task: T-P6-498
---

CCR-EL-508 — T-P6-498 (soundness; TSL-S2; EL-COMP-005 §2.1, EL-COMP-013 §3): a program with reads under a key nobody knows, which calls no value out of data in sight, is accepted under one stated condition, `a:keyed-reads.<name>.1`, that lists each read. What rests on it is counted apart. Tests: `packages/front/test/function-through-a-key.test.ts`, `packages/front/test/keyed-reads-of-the-project.test.ts`, `packages/front/test/values-of-a-package.test.ts`

## spec/components/005-tsir-v0.md

CCR-EL-508 — T-P6-498 (soundness; TSL-S2; ADR-EL-005): in §2.1 a read under a key nobody knows refuses the state only of a program that calls, in sight, a value out of data. Else each declaration that it would refuse has the assumption `a:keyed-reads.<name>.1`. What a package is given is no call in sight, and what it gives back is not shown. The reads, and code that builds code, are looked for in all code of the project, whoever imports it: before, a module extracted alone was accepted where a file that does not import it builds code. No change of the format.

## spec/components/013-tsl-report.md

CCR-EL-508 — T-P6-498 (TSL-S2; TSL-C3): `a:keyed-reads.<name>.<n>` is of the declaration `<name>`; `summary.provenUnderKeyedReads` counts the proven theorems that rest on it, and the line of TSL-C3 says how many declarations count only under it.
