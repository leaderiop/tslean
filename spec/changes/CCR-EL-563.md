---
date: 2026-12-28
task: T-P6-563
---

CCR-EL-563 — T-P6-563 (TSL-S2): a name that a file without import and export declares is refused with `TSL-E011` where another file uses it, and where another file or the library declares it too. The checker has one global name there, and Node a local one, so a result was about a value that the program does not read. Tests: `packages/front/test/script-files.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-563 — T-P6-563: `TSL-E011` has a meaning.

## spec/subset/002-supported-subset-v1.md

CCR-EL-563 — T-P6-563: rule TYPE-IN-1d.
