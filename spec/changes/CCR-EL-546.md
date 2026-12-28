---
date: 2026-12-28
task: T-P6-546
---

CCR-EL-546 — T-P6-546 (TSL-S2): an import for which Node loads another file than the checker read is refused with `TSL-E010`; where the files alone do not tell, the report has the entry `a:files.1`. A result was about the file of the checker, and nothing said that another one runs. Tests: `packages/front/test/imported-files.test.ts`, `packages/front/test/node-file.test.ts`

## spec/components/008-tsl-diagnostics.md

CCR-EL-546 — T-P6-546: `TSL-E010` has a meaning, and what is compared is said.

## spec/components/013-tsl-report.md

CCR-EL-546 — T-P6-546: the entry `a:files.1`.

## spec/subset/002-supported-subset-v1.md

CCR-EL-546 — T-P6-546: rule TYPE-IN-1c.
