---
date: 2026-12-28
task: T-P6-548
---

CCR-EL-545 — T-P6-548 (TSL-S2): a program that holds one source file under two paths, through a symbolic link, is refused with `TSL-E009`. Node loads such a file once, and the checker reads two, so a write through one path was missed where the other is read. Test: `packages/front/test/linked-files.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-545 — T-P6-548: `TSL-E009` has a meaning.

## spec/subset/002-supported-subset-v1.md

CCR-EL-545 — T-P6-548: rule TYPE-IN-1b.
