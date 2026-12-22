---
id: T-P6-87
title: "A module constant regular expression that no code can write is not module state: tempo's `iso8601Match`"
phase: P6
lane: front
status: in-progress
owner: wf132-impl-T-P6-87
claimed_at: 2026-12-22T23:25Z
size: S
priority: critical-path
depends_on: [T-P6-60]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/regexp-constants.test.ts"
  - "packages/front/test/fixtures/regexp-constants/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/census.json"
  - ".reports/tsl/census/generality/report.md"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-365
---

# T-P6-87 — regexp constants are not writable state

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
An exported `const r = /…/` is refused `TSL-E244` only when code the model does not run can really change what a read of it observes.

## Why
`iso8601Match` (`src/iso8601.ts:6`) is refused: "holds module state that the function add, which is not extracted (src/add.ts:17:1) can write". `iso8601` and `fromISO` read it, so `date()` is refused with them.

## Read first
- `packages/front/src/lower/module-init.ts`; T-P6-43 / T-P6-44 (regular expressions, `match`), T-P2-56 (module state); spec 007

## Instructions
1. Find the path by which `add` reaches the constant first; record it. A flagless, non-sticky expression still has a writable `lastIndex` (read by nothing without `g`/`y`) and can be given own properties or recompiled (`compile`, Annex B): say for each what observes it, and refuse where something does.
2. A `g` or `y` expression is real state: `test`/`exec` write `lastIndex`. It stays refused.
3. The rule must rest on what the unmodelled code can do to THIS value, not on the constant's name or on tempo's shape.


## Acceptance criteria
- [ ] `npx vitest run packages/front/test/regexp-constants.test.ts` → exit 0: a flagless constant reachable from an unextracted function is extracted; the `g`, the `y`, the `compile` and the written-property cases are refused
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Other module state.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
