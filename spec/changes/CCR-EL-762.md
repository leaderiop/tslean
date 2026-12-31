---
date: 2026-12-31
task: T-P6-762
---

CCR-EL-762 — T-P6-762 (TSL-S1; EL-COMP-008): a declaration that holds an error of TypeScript under `@ts-ignore` or `@ts-expect-error` is refused with the new code `TSL-E254`, and so is what takes its types from a place with such an error. `"ab".padEnd(b)` with a bigint `b` was accepted and said not to throw; it throws in Node.

## spec/components/008-tsl-diagnostics.md

CCR-EL-762 — T-P6-762: the section of `TSL-E254`.
