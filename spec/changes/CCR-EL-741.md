---
date: 2026-12-31
task: T-P6-757
---

CCR-EL-741 — T-P6-757: exit 1 of `ts-lean verify` always comes with a report. Before, a build that replaced a compiled file while `verify` read it ended the run with a stack trace and exit 1, the code of the verdict `fail`, and a report of an earlier run stayed at the path. Now `verify` looks again, and when the folder does not come to rest it has no result (exit 5). The same holds where the marks found such a file and the proofs were behind the wall: that failed the audit step before, with the advice to start again. Other errors that nobody expected exit 5 when they come from the system and 4 when they are of `ts-lean`. A report of an earlier run is removed unless the run ends with a usage error.

## spec/components/013-tsl-report.md

CCR-EL-741 — T-P6-757: the comparison with the traces, a build beside the run, and what each exit code says.
