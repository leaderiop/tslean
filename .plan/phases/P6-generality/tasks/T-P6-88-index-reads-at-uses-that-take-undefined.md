---
id: T-P6-88
title: "With `noUncheckedIndexedAccess` off, an index read is lowered where its use takes `undefined`: `Number(matches[2])`"
phase: P6
lane: front
status: in-progress
owner: wf132-impl-T-P6-88
claimed_at: 2026-12-22T23:24:45Z
size: S
priority: critical-path
depends_on: [T-P6-60]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/unchecked-index-uses.test.ts"
  - "packages/front/test/fixtures/unchecked-index-uses/**"
  - "packages/translate/test/unchecked-index-uses.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/006-jsnum-semantics.md"
  - "fixtures/README.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-364
---

# T-P6-88 — index reads at uses that take undefined

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
With the flag off, `xs[i]` at a use that JavaScript defines on `undefined` (`Number(x)`, a template literal, `typeof x`, truthiness, `=== undefined`) is lowered as a read of type `T | undefined`, as it would be with the flag on. A use that needs the element stays `TSL-E246`.

## Why
tempo's `iso8601` is refused `TSL-E246` at `Number(matches[2])` (`src/iso8601.ts:16`): "an index read whose use needs the element". `Number(undefined)` is `NaN`, so this use does not need it. `date()` calls `iso8601`.

## Read first
- `packages/front/src/lower/expr.ts` (the three `TSL-E246` sites; hub, keep the edit local), T-P6-27 and ADR-EL-006 clause (e), T-P6-44 (match results)

## Instructions
1. List the uses clause (e) already admits and state the general rule; do not add one call by name if the parameter's declared type already says that it takes `undefined`.
2. `typeof matches[3] !== undefined` (sic, tempo compares with the value `undefined`) is always true: keep JavaScript's meaning.


## Acceptance criteria
- [ ] `npx vitest run packages/front/test/unchecked-index-uses.test.ts packages/translate/test/unchecked-index-uses.test.ts` → exit 0: the shape of `iso8601`, each admitted use with an out-of-range read and an unmatched group, one refused use of each kind, Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Turning the flag on for a corpus library.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
