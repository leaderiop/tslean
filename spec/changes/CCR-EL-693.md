---
date: 2026-12-30
task: T-P6-713
---

CCR-EL-693 — T-P6-713: check-step 80-old-compiled-files removes what an earlier commit left compiled, after the Lake builds and before the tests. `ts-lean verify` reads every compiled file under `.lake/build`, and the build of `TsLean.Tests` is reused by step 51 without being made again, so the runs of about 30 test files had no key and were made in every full check.

## spec/process/definitions-of-done.md

CCR-EL-693 — T-P6-713: merge-gate 60, no compiled file of another commit.
