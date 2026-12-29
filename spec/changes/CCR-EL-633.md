---
date: 2026-12-29
task: T-P6-314
---

CCR-EL-633 — T-P6-314 (TSL-S3, TSL-C3; EL-COMP-009 §8.8, EL-PROC-02): the end-to-end values of the three scored libraries are run in Node and in Lean on the same inputs, and the generality census (`tsl-census-generality/4`) says beside the end-to-end number how many were compared, by name and with the cases of each in `against-node.md`. A value that differs, and a number of compared values that falls, fail the census. The TSL-C3 definition, threshold and figures are unchanged. Tests: `packages/cli/test/libraries-against-node.test.ts`, `tests/census-against-node.test.ts`

## spec/components/009-drt-encoding.md

CCR-EL-633 — T-P6-314: §8.8: a foreign project against Node, its four verdicts, and the guarded numbers.

## spec/process/definitions-of-done.md

CCR-EL-633 — T-P6-314: merge gate 50 also holds `against-node.md`, and fails when a library value differs from Node or when fewer are compared.
