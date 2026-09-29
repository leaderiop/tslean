---
id: T-P0-37
title: "`T | null | undefined` maps to a single `none`: `null` and `undefined` are conflated (silently wrong meaning)"
phase: P0
lane: front
status: in-progress
owner: omp-front-37
claimed_at: 2026-09-29T13:36:46Z
size: M
priority: critical-path
depends_on: [T-P0-35]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/**"
  - "packages/translate/test/**"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/types.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-148
---

# T-P0-37 — `T | null | undefined` maps to a single `none`: `null` and `undefined` are conflated

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-35

## Goal

A parameter/field/local typed `T | null | undefined` (TSIR `option` with `none: "both"`) must not silently identify `null` with `undefined`. Either refuse it with a located diagnostic (preferred for v0) or model the two absent values distinctly.

## Why (probed 2026-09-29 by the T-P0-35 reviewer): SILENT WRONG MEANING

Extract + real Lean of `(a: number | null | undefined): boolean => a === undefined` emits `(a).isNone`, and `isNone none = true`; JS `null === undefined` is `false`, so a caller passing `null` gets the wrong answer. Likewise `(a: number|null|undefined, b: number|null|undefined) => a === b` emits `none, none => pure true` (JS: `null === undefined` false); the string and boolean options emit structural `==` with the same conflation. `a === null` on such a type emits `a == ()` (does not elaborate: loud, T-P0-36 class). Pre-existing (T-P0-35 does not change it), not in the corpus census.

## Deliverables

- front: decide from the type mapper's `none` field; every `option` whose `none` is `"both"` is refused (new code in the `TSL-E1xx` block, spec 008 row + CCR reserved at claim) unless the corpus census shows it is used (then model it, and record why); tests for parameter, return, field and local positions; census before/after.
- If refused: the message says to use `T | undefined` or `T | null`.

## Acceptance criteria

- [ ] the two probes above are refused (front-end test, fails before) and the corpus census is unchanged or every change is listed with its reason
- [ ] `pnpm check` exits 0

## Out of scope

- `T | undefined` and `T | null` alone (already exact).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-35 review)
- Evidence: scratch fixture (deleted) `isUndef`/`isNull`/`bothOpt`/`strBoth`, emitted Lean and `#eval`.
