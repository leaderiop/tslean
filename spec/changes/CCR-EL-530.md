---
date: 2026-12-28
task: T-P6-541
---

CCR-EL-530 — T-P6-541 (TSL-S2): `noCheck` on refuses the project with `TSL-E002`, also through `extends`. The checker reported nothing then, and `const n: number = "x" as string` was extracted as a number. Test: `packages/front/test/project.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-530 — T-P6-541: `noCheck` is one more condition of `TSL-E002`.

## spec/subset/002-supported-subset-v1.md

CCR-EL-530 — T-P6-541: rule TYPE-IN-1 names `noCheck`.
