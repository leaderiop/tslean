---
date: 2026-12-29
task: T-P6-640
---

CCR-EL-640 — T-P6-640 (TSL-S2): a function that code of the program can call before a value it reads at module level is there has an entry, `a:held-early.<name>.1`. It was proven to answer the value, where Node answers `undefined` or throws. A module whose loading always throws is refused, `TSL-E242`, with the modules that surely load it. Tests: `packages/front/test/held-early.test.ts`, `packages/cli/test/function-input-register.test.ts`, `tests/record-tsir.test.ts`

## spec/components/007-ownership-tier1.md

CCR-EL-640 — T-P6-640: §9, *A function that runs before a value it reads is there*.

## spec/components/013-tsl-report.md

CCR-EL-640 — T-P6-640: §3 and §4, the entry `a:held-early.<name>.<n>`.

## spec/components/008-tsl-diagnostics.md

CCR-EL-640 — T-P6-640: `TSL-E242`, a `throw` at module level.

## spec/components/005-tsir-v0.md

CCR-EL-640 — T-P6-640: §2.1, a `throw` at module level refuses its module.
