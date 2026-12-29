---
date: 2026-12-29
task: T-P6-491
---

CCR-EL-505 — T-P6-491 (TSL-S2): Lake is never called outside the wall in a workspace that is not ours. `verify` already writes each lakefile and manifest itself and fetches nothing (CCR-EL-511); what was left is the repository without `--root`: `analyze`, `verify` and `drt` took a folder at or above the working directory for it and ran its `lakefile.lean`. It is now the one that the program belongs to. Test: `packages/cli/test/oracle-build.test.ts`

## spec/components/010-smt-analyzer.md

CCR-EL-505 — T-P6-491: the default of `--root`.

## spec/components/013-tsl-report.md

CCR-EL-505 — T-P6-491: §1.2 says which repository is used without `--root`, and why none is looked for.
