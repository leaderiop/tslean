---
date: 2026-12-28
task: T-P6-545
---

CCR-EL-542 — T-P6-545 (TSL-S2): a project with `references` is opened without them, so that the program that is extracted is the one that is checked. TypeScript reports nothing in the sources of a referenced project, and `export const n: number = "x" as string` there was extracted as a number. Test: `packages/front/test/project-references.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-542 — T-P6-545: how a project with `references` is read, and more conditions of `TSL-E002` and `TSL-E003`.

## spec/subset/002-supported-subset-v1.md

CCR-EL-542 — T-P6-545: rule TYPE-IN-1a.
