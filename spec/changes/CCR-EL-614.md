---
date: 2026-12-29
task: T-P6-614
---

CCR-EL-614 — T-P6-614 (EL-COMP-013): the program that audits is loaded as the repository compiled it, when that file has the committed SHA-256; the report says which form was used.

## spec/components/013-tsl-report.md

CCR-EL-614 — T-P6-614: each Lean run of `verify` read about 2,000 lines of our own text first, about eight seconds of processor time. The text is now also the module `lean/TsLeanJudge.lean`. Its compiled file is used when its SHA-256 is the committed one, and the text is read otherwise. This replaces decision C of T-P6-419 ("the audit as a compiled program: no"), by the coordinator on 2026-12-29. New optional key: `project.auditProgram`. The digest of a report leaves it out, since it can differ between machines while nothing else does.
