---
id: T-P6-90
title: "With `noUncheckedIndexedAccess` off, a name bound to an index read is lowered where its uses take `undefined`: `const tz = m[8]`, `const [, Y] = m`"
phase: P6
lane: front
status: in-progress
owner: wf134-impl-T-P6-90
claimed_at: 2026-12-23T05:04:54Z
size: M
priority: critical-path
depends_on: [T-P6-86, T-P6-88]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/unchecked-index-names.test.ts"
  - "packages/front/test/fixtures/unchecked-index-names/**"
  - "packages/translate/test/unchecked-index-names.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "packages/front/test/destructuring-defaults.test.ts"
  - "packages/front/test/destructuring-parameters.test.ts"
  - "packages/translate/test/flag-dependent-types.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/fixtures/index-semantics/unchecked/**"
  - "packages/translate/test/fixtures/flow-conversions/unchecked/**"
  - "packages/front/test/lower-panic.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-368
---

# T-P6-90 — names bound to an index read, flag off

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf132-impl-T-P6-86, from T-P6-86's Instruction 3 (what still refuses tempo's `fromISO`).

## Goal
With the flag off, a `const` (or a name of a destructuring pattern without a default) bound to an index read holds the read as `T | undefined`, and is lowered when every use of the name takes `undefined` by T-P6-88's rule, or reads it where the program has narrowed `undefined` away. A name with a use that needs the element stays `TSL-E246`.

## Why
With T-P6-86, tempo's `fromISO` is refused `TSL-E246` at the name `Y` (`src/date.ts:14:12`), and `offsetToSecs` at `_` (`src/common.ts:370:10`). Measured on scratch copies of `fromISO` under tempo's flags: the declarations `const [, Y, M, …] = m`, `const tz = m[8]` and `const [, sign, oh, om, …] = tz.match(…)!` are each refused `TSL-E246`; the same body with a default on each of those names is extracted and emitted, so nothing else in it is refused. `date()` calls `fromISO`, and T-P6-03b's properties go through `date()`.

## Read first
- `packages/front/src/lower/stmt.ts` (`bindPatternNames`, `lowerDeclarationList`), `packages/front/src/lower/expr.ts` (`uncheckedIndexReadType`, `useTakesAbsent`; hub, keep the edit local), ADR-EL-006 clause (e), T-P6-27, T-P6-88

## Instructions
1. The checker types every read of the name as the element, so that type is no evidence at any use: decide each use from the model's type of the name, never from the checker's type at the read.
2. In `fromISO`, `Y` and `M` are interpolated (`undefined` prints `undefined`), `tz` is compared, tested and called on after the test, and `sign`, `oh`, `om` are compared, given to `Number` and interpolated.
3. A closure that captures the name, a reassigned `let`, and a name that flows on (an argument, a returned value, an element of a literal) follow the same rule or stay refused; test each.
4. A name no use of which is lowered (`_` in `offsetToSecs`) needs no element.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/unchecked-index-names.test.ts packages/translate/test/unchecked-index-names.test.ts` → exit 0: the shape of `fromISO`, each admitted use with an out-of-range read and an unmatched group, one refused use of each kind, Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Turning the flag on for a corpus library.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
