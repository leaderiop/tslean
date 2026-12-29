---
date: 2026-12-29
task: T-P6-554
---

CCR-EL-554 — T-P6-554 (TSL-S2): the report names the declaration files whose types a result believes, in one entry, `a:declared-types.1`. Nothing said that a parameter of a type of a package has only the values that its declaration file states. A `for…of` over a value whose elements an added iterator types is refused, `TSL-E214`, as a spread is. Tests: `packages/front/test/declared-types.test.ts`, `packages/cli/test/declared-types-report.test.ts`

## spec/components/007-ownership-tier1.md

CCR-EL-554 — T-P6-554: §9, *The types that a declaration file states*.

## spec/components/013-tsl-report.md

CCR-EL-554 — T-P6-554: §4, the entry `a:declared-types.1` and its `files`.

## spec/components/005-tsir-v0.md

CCR-EL-554 — T-P6-554: the manifest's key `declaredTypes`.

## spec/subset/002-supported-subset-v1.md

CCR-EL-554 — T-P6-554: TYPE-IN-3 has the `for…of` and the entry.
