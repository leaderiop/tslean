---
date: 2026-12-28
task: T-P6-473
---

CCR-EL-502 — T-P6-473 (TSL-S2; EL-COMP-013 §1.3, §3): the audit refuses a name that a reader would take for another one (`lookalike-name`), and a printed statement has the code of each character that is not seen. Test: `packages/cli/test/axiom-audit.test.ts`

## spec/components/013-tsl-report.md

CCR-EL-502 — T-P6-473: §1.3 *lookalike-name*: two names that differ only in characters that look alike, by Unicode's table, are a finding of the audit; a name with a direction mark is one too. §3: a character that is not seen stands as its code in a printed statement. A library with names in another script than Latin has no new finding.
