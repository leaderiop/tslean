---
date: 2026-12-28
task: T-P6-424
---

CCR-EL-488 — T-P6-424 (D-33; EL-COMP-013 revision 1.41 §3): `ts-lean verify` audits its libraries and reads the theorems in one Lean run, so the kernel is given each declaration once. Any finding or failure of that run leads to the separate runs as before. Test: `packages/cli/test/verdict.test.ts`

## spec/components/013-tsl-report.md

CCR-EL-488 — T-P6-424 (D-33): §3 *One replay* is new. `ts-lean verify` audits its libraries and reads the theorems in one Lean run, which gives each declaration outside the toolchain to the kernel once and not up to three times. Nothing that the report says changes: any finding, crash or time limit of that run leads to the separate runs, which say what is wrong as before
