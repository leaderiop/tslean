---
date: 2026-12-28
task: T-P6-567
---

CCR-EL-571 — T-P6-567 (TSL-S2; EL-COMP-013 §1.3): the audit step refuses a name that a reader would take for a refused declaration of the program (`lookalike-refused`), and says a pair of names once. Test: `packages/cli/test/verdict.test.ts`

## spec/components/013-tsl-report.md

CCR-EL-571 — T-P6-567: §1.3 *lookalike-refused*: a name of the libraries that looks like a declaration that was refused, or has its very name, is a finding of the audit step, with the name of the refused one. A pair that both libraries hold, or whose names both have an unusual character, is one finding.
