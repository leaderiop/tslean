---
date: 2026-12-28
task: T-P6-513
---

CCR-EL-510 — T-P6-513 (TSL-S2): `verify --project` removes what Lake made in its workspace once in each run, before its first build. A project could bring compiled files in it: with an `Index.olean` of `n * 3` and the trace of the shown program, `double 2 = 6` was PROVEN of `n * 2`. A name that neither `verify` nor Lake puts there, a link, and a proof folder inside the workspace are refused by name, and nothing is removed then. With `--lake-root`, where the compiled files are the user's, the report names the packages that were compiled before the run (`project.compiledBefore`) and each theorem has the assumption `b:compiled-before`; that they are built from their sources is T-P6-515. Tests: `packages/cli/test/verify-shipped-build.test.ts`, `packages/cli/test/pipeline.test.ts`

## spec/components/013-tsl-report.md

CCR-EL-510 — T-P6-513: §1.2 and §2 say what holds of compiled files at `--lake-root` and define `project.compiledBefore`; §4 has the entry `b:compiled-before`; §1.3 says that each run builds the generated workspace anew, and what it refuses.
