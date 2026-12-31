---
date: 2026-12-31
task: T-P6-596
---

CCR-EL-797 — T-P6-596: a type predicate was an assumption where its body proves it by `typeof` and a literal, or by `Array.isArray`; and the entry did not say which value passes.

## spec/components/013-tsl-report.md

CCR-EL-797 — T-P6-596: a body that asks a value after its `typeof`, `Array.isArray` and `every` can prove a predicate; the entry of another names the values that pass, as an array or a `Date` for `Record<string, unknown>`.
